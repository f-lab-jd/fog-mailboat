import { ethers, fhevm, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

const DOCK_NAMES = ["NW", "NE", "SW", "SE"] as const;

// Live coprocessor/KMS can lag a block or two behind the mined tx: retry decrypts briefly.
async function withRetry<T>(label: string, fn: () => Promise<T>, attempts = 10, delayMs = 4000): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i >= attempts) throw err;
      console.log(`  ...${label} not ready (attempt ${i}/${attempts}), retrying in ${delayMs / 1000}s`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

async function main() {
  await fhevm.initializeCLIApi();

  const [captain] = await ethers.getSigners();
  const isLive = !fhevm.isMock;
  const totalRounds = Number(process.env.ROUNDS ?? (isLive ? 1 : 3));
  const explorer = network.name === "sepolia" ? "https://sepolia.etherscan.io/tx/" : "";

  // Mock network: deploy a fresh contract. Live network (Sepolia): attach to the deployed
  // contract recorded by scripts/deploy.ts so the run produces verifiable Etherscan receipts.
  let addr: string;
  if (isLive) {
    const recordPath = path.join(__dirname, "..", "deployments", `${network.name}.json`);
    if (!fs.existsSync(recordPath)) {
      throw new Error(`No deployment record at ${recordPath}. Run npm run deploy:${network.name} first.`);
    }
    addr = JSON.parse(fs.readFileSync(recordPath, "utf-8")).address;
  } else {
    const Factory = await ethers.getContractFactory("FogMailboat");
    const deployed = await Factory.deploy();
    await deployed.waitForDeployment();
    addr = await deployed.getAddress();
  }
  const contract = await ethers.getContractAt("FogMailboat", addr);
  const txLog: { round: number; step: string; hash: string; gasUsed: string }[] = [];

  console.log("=======================================================");
  console.log(" Fog Mailboat — End-to-End FHEVM Playtest");
  console.log("=======================================================");
  console.log(`Contract: ${addr}`);
  console.log(`Network : ${network.name}${isLive ? " (live relayer + KMS)" : " (mock)"}`);
  console.log(`Captain : ${captain.address}\n`);

  const pending = await contract.activeRoundByPlayer(captain.address);
  if (pending !== 0n) {
    throw new Error(`Captain already has active round #${pending}. Finish it in the web app first.`);
  }

  for (let roundNum = 1; roundNum <= totalRounds; roundNum++) {
    const chart = (await contract.previewNextHarbor(captain.address)).map(Number);
    const axis = roundNum % 2 === 1 ? 0 : 1; // alternate N/S and E/W
    const axisLabel = axis === 0 ? "North/South" : "East/West";

    const t0 = Date.now();
    const startTx = await contract.connect(captain).startRound(axis);
    const startRec = await startTx.wait();
    const tStart = Date.now() - t0;

    const roundId = await contract.activeRoundByPlayer(captain.address);
    const round = await contract.getRound(roundId);

    const t1 = Date.now();
    const clue = await withRetry("userDecrypt", () => fhevm.userDecryptEbool(round.clueHandle, addr, captain));
    const tClue = Date.now() - t1;

    const clueText =
      axis === 0
        ? clue
          ? "Fog in NORTH (NW / NE)"
          : "Fog in SOUTH (SW / SE)"
        : clue
        ? "Fog in WEST (NW / SW)"
        : "Fog in EAST (NE / SE)";

    // Round 1 & 3: Safe play; Round 2: Bold gamble across foggy half!
    let dockA: number;
    let dockB: number;
    let strategy: string;
    if (roundNum === 2) {
      strategy = "GAMBLE";
      [dockA, dockB] =
        axis === 0 ? (clue ? [0, 3] : [2, 1]) : clue ? [0, 3] : [1, 2];
    } else {
      strategy = "SAFE";
      [dockA, dockB] =
        axis === 0 ? (clue ? [2, 3] : [0, 1]) : clue ? [1, 3] : [0, 2];
    }

    const t2 = Date.now();
    const commitTx = await contract.connect(captain).commitRoute(roundId, dockA, dockB);
    const commitRec = await commitTx.wait();
    const tCommit = Date.now() - t2;

    const t3 = Date.now();
    const pubDec = await withRetry("publicDecrypt", () => fhevm.publicDecrypt([round.fogHandle]));
    const clearFog = Number(pubDec.clearValues[round.fogHandle]);
    const tPubDec = Date.now() - t3;

    const t4 = Date.now();
    const revealTx = await contract
      .connect(captain)
      .revealAndScore(roundId, clearFog, pubDec.decryptionProof);
    const revealRec = await revealTx.wait();
    const tReveal = Date.now() - t4;

    const finalRound = await contract.getRound(roundId);
    txLog.push(
      { round: Number(roundId), step: "startRound", hash: startTx.hash, gasUsed: String(startRec?.gasUsed) },
      { round: Number(roundId), step: "commitRoute", hash: commitTx.hash, gasUsed: String(commitRec?.gasUsed) },
      { round: Number(roundId), step: "revealAndScore", hash: revealTx.hash, gasUsed: String(revealRec?.gasUsed) }
    );

    console.log(`--- Round #${roundId.toString()} (${strategy}) ---`);
    console.log(
      `  Chart    : NW=${chart[0]}, NE=${chart[1]}, SW=${chart[2]}, SE=${chart[3]}`
    );
    console.log(`  Sonar    : ${axisLabel} -> ${clueText} (1-bit private decrypt: ${tClue}ms)`);
    console.log(`  Route    : ${DOCK_NAMES[dockA]} + ${DOCK_NAMES[dockB]}`);
    console.log(`  Fog Dock : ${DOCK_NAMES[clearFog]} (KMS proof verified on-chain)`);
    console.log(
      `  Outcome  : ${finalRound.hitFog ? "FOG TURNBACK (0 mailbags)" : `DELIVERED +${finalRound.score.toString()} mailbags`}`
    );
    console.log(
      `  Gas      : start=${startRec?.gasUsed} | commit=${commitRec?.gasUsed} | reveal=${revealRec?.gasUsed}`
    );
    console.log(
      `  Latency  : start=${tStart}ms | userDecrypt=${tClue}ms | commit=${tCommit}ms | publicDecrypt=${tPubDec}ms | reveal=${tReveal}ms\n`
    );
  }

  // Return to port so delivered mailbags count toward totalScore (unbanked cargo is at risk).
  const voyage = await contract.getVoyage(captain.address);
  if (voyage.cargoAtSea > 0n) {
    const bankTx = await contract.connect(captain).bankCargo();
    const bankRec = await bankTx.wait();
    console.log(`Banked  : ${voyage.cargoAtSea} mailbags after ${voyage.legsSailed} legs (gas=${bankRec?.gasUsed})\n`);
    txLog.push({ round: 0, step: "bankCargo", hash: bankTx.hash, gasUsed: String(bankRec?.gasUsed) });
  }

  const stats = await contract.getPlayerStats(captain.address);
  console.log("Final Captain Voyage Stats:", {
    roundsCompleted: Number(stats.roundsCompleted),
    successfulDeliveries: Number(stats.successfulDeliveries),
    fogTurnbacks: Number(stats.fogTurnbacks),
    totalScore: Number(stats.totalScore),
    bestRoundScore: Number(stats.bestRoundScore),
    bestStreak: Number(stats.bestStreak),
  });

  if (isLive) {
    console.log("\nVerifiable transactions:");
    for (const t of txLog) console.log(`  #${t.round} ${t.step.padEnd(15)} gas=${t.gasUsed.padStart(7)}  ${explorer}${t.hash}`);
    const outPath = path.join(__dirname, "..", "deployments", `${network.name}-playtest.json`);
    fs.writeFileSync(
      outPath,
      JSON.stringify({ network: network.name, contract: addr, captain: captain.address, ranAt: new Date().toISOString(), txs: txLog }, null, 2) + "\n"
    );
    console.log(`Saved   : ${outPath}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
