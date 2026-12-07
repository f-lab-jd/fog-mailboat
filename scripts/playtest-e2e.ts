import { ethers, fhevm } from "hardhat";

const DOCK_NAMES = ["NW", "NE", "SW", "SE"] as const;

async function main() {
  await fhevm.initializeCLIApi();

  if (!fhevm.isMock) {
    throw new Error("playtest-e2e.ts is intended for local Hardhat FHEVM mock network.");
  }

  const [captain] = await ethers.getSigners();
  const Factory = await ethers.getContractFactory("FogMailboat");
  const contract = await Factory.deploy();
  await contract.waitForDeployment();
  const addr = await contract.getAddress();

  console.log("=======================================================");
  console.log(" Fog Mailboat — End-to-End Local FHEVM Playtest");
  console.log("=======================================================");
  console.log(`Contract: ${addr}`);
  console.log(`Captain : ${captain.address}\n`);

  for (let roundNum = 1; roundNum <= 3; roundNum++) {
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
    const clue = await fhevm.userDecryptEbool(round.clueHandle, addr, captain);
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
    const pubDec = await fhevm.publicDecrypt([round.fogHandle]);
    const clearFog = Number(pubDec.clearValues[round.fogHandle]);
    const tPubDec = Date.now() - t3;

    const t4 = Date.now();
    const revealTx = await contract
      .connect(captain)
      .revealAndScore(roundId, clearFog, pubDec.decryptionProof);
    const revealRec = await revealTx.wait();
    const tReveal = Date.now() - t4;

    const finalRound = await contract.getRound(roundId);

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

  const stats = await contract.getPlayerStats(captain.address);
  console.log("Final Captain Voyage Stats:", {
    roundsCompleted: Number(stats.roundsCompleted),
    successfulDeliveries: Number(stats.successfulDeliveries),
    fogTurnbacks: Number(stats.fogTurnbacks),
    totalScore: Number(stats.totalScore),
    bestRoundScore: Number(stats.bestRoundScore),
    bestStreak: Number(stats.bestStreak),
  });
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
