import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import type { Contract } from "ethers";

const AXIS_NS = 0; // NorthSouth: true => North {NW=0, NE=1}, false => South {SW=2, SE=3}
const AXIS_EW = 1; // EastWest:   true => West  {NW=0, SW=2}, false => East  {NE=1, SE=3}
const AXIS_BLIND = 2; // Blind leg: no sonar clue, 2x mailbags

const STATUS_NONE = 0n;
const STATUS_ACTIVE = 1n;
const STATUS_COMMITTED = 2n;
const STATUS_REVEALED = 3n;

describe("FogMailboat (FHEVM Confidential Gaming)", function () {
  let contract: Contract;
  let contractAddress: string;
  let alice: HardhatEthersSigner;
  let bob: HardhatEthersSigner;
  let judge: HardhatEthersSigner;

  beforeEach(async function () {
    if (!fhevm.isMock) {
      this.skip();
    }
    [alice, bob, judge] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("FogMailboat");
    contract = await Factory.deploy();
    await contract.waitForDeployment();
    contractAddress = await contract.getAddress();
  });

  // Voyages carry 3 sonar charges. Long test loops bank the hold to refill them so each
  // loop iteration exercises the same single-leg mechanics as before.
  async function startLeg(signer: HardhatEthersSigner, axis: number) {
    if (axis !== AXIS_BLIND && (await contract.activeRoundByPlayer(signer.address)) === 0n) {
      const voyage = await contract.getVoyage(signer.address);
      if (Number(voyage.pingsUsed) >= 3 && Number(voyage.cargoAtSea) > 0) {
        await (await contract.connect(signer).bankCargo()).wait();
      }
    }
    return contract.connect(signer).startRound(axis);
  }

  async function revealRound(roundId: bigint, caller: HardhatEthersSigner = alice) {
    const round = await contract.getRound(roundId);
    const decrypted = await fhevm.publicDecrypt([round.fogHandle]);
    const clearValue = Number(decrypted.clearValues[round.fogHandle]);
    const tx = await contract
      .connect(caller)
      .revealAndScore(roundId, clearValue, decrypted.decryptionProof);
    const receipt = await tx.wait();
    return {
      clearFogDock: clearValue,
      decryptionProof: decrypted.decryptionProof as string,
      receipt,
      roundAfter: await contract.getRound(roundId),
    };
  }

  describe("1. Harbor Manifests & On-Chain Randomness", function () {
    it("starts player round 0 with canonical asymmetric chart [5, 1, 1, 2] and rotates later rounds", async function () {
      const round0 = await contract.previewNextHarbor(alice.address);
      expect(round0.map(Number)).to.deep.equal([5, 1, 1, 2]);

      const distinctLayouts = new Set<string>();
      let prevLayout = "";
      for (let i = 0; i < 12; i++) {
        const chart = (await contract.previewHarbor(alice.address, i)).map(Number);
        expect(chart.length).to.equal(4);
        // Every layout must have a high-value standout dock (>= 5) and low flank docks (<= 3)
        expect(Math.max(...chart)).to.be.gte(5);
        expect(Math.min(...chart)).to.be.lte(2);
        const key = chart.join(",");
        expect(key, "Consecutive rounds must not repeat identical chart").to.not.equal(prevLayout);
        prevLayout = key;
        distinctLayouts.add(key);
      }
      expect(distinctLayouts.size).to.be.gte(8);
    });

    it("draws secret fog dock via FHE.randEuint8(4) strictly within [0, 3] with non-constant outcomes", async function () {
      const seenFogDocks = new Set<number>();

      for (let i = 0; i < 10; i++) {
        const axis = i % 2 === 0 ? AXIS_NS : AXIS_EW;
        const startTx = await startLeg(alice, axis);
        await startTx.wait();
        const roundId = await contract.activeRoundByPlayer(alice.address);

        const round = await contract.getRound(roundId);
        expect(round.fogHandle).to.not.equal(ethers.ZeroHash);
        expect(round.clueHandle).to.not.equal(ethers.ZeroHash);

        // Player decrypts 1-bit sonar clue
        const clue = await fhevm.userDecryptEbool(round.clueHandle, contractAddress, alice);

        // Lock route and reveal
        await (await contract.connect(alice).commitRoute(roundId, 2, 3)).wait();
        const { clearFogDock } = await revealRound(roundId, alice);

        expect(clearFogDock).to.be.gte(0).and.lte(3);
        seenFogDocks.add(clearFogDock);

        // Verify 1-bit clue accuracy mathematically
        if (axis === AXIS_NS) {
          expect(clue).to.equal(clearFogDock < 2);
        } else {
          expect(clue).to.equal(clearFogDock === 0 || clearFogDock === 2);
        }
      }

      // With 10 uniform draws from {0,1,2,3}, seeing at least 2 distinct docks has P > 0.99999
      expect(seenFogDocks.size).to.be.gte(2);
    });
  });

  describe("2. Strict Confidentiality & ACL Isolation", function () {
    it("allows ONLY the round player to decrypt the 1-bit clue, and NEVER allows anyone to decrypt fogDock early", async function () {
      await (await startLeg(alice, AXIS_NS)).wait();
      const roundId = await contract.activeRoundByPlayer(alice.address);
      const round = await contract.getRound(roundId);

      // 1) Alice CAN user-decrypt her 1-bit sonar clue
      const aliceClue = await fhevm.userDecryptEbool(round.clueHandle, contractAddress, alice);
      expect(typeof aliceClue).to.equal("boolean");

      // 2) Bob CANNOT user-decrypt Alice's 1-bit clue
      let bobClueFailed = false;
      try {
        await fhevm.userDecryptEbool(round.clueHandle, contractAddress, bob);
      } catch {
        bobClueFailed = true;
      }
      expect(bobClueFailed, "Bob must not be able to decrypt Alice's sonar clue").to.equal(true);

      // 3) Even Alice CANNOT user-decrypt the secret fogDock handle!
      let aliceFogFailed = false;
      try {
        await fhevm.userDecryptEuint(
          FhevmType.euint8,
          round.fogHandle,
          contractAddress,
          alice
        );
      } catch {
        aliceFogFailed = true;
      }
      expect(aliceFogFailed, "Player must never be able to user-decrypt fogDock").to.equal(true);

      // 4) Public decryption of fogDock MUST fail before route is committed
      let earlyPublicDecryptFailed = false;
      try {
        await fhevm.publicDecrypt([round.fogHandle]);
      } catch {
        earlyPublicDecryptFailed = true;
      }
      expect(
        earlyPublicDecryptFailed,
        "fogDock must not be publicly decryptable before commitRoute"
      ).to.equal(true);
    });
  });

  describe("3. Safe vs Gamble Payoff Math & Deterministic Audit", function () {
    it("guarantees exact safe-half payout when avoiding the clue-flagged half", async function () {
      for (let i = 0; i < 6; i++) {
        const axis = i % 2 === 0 ? AXIS_NS : AXIS_EW;
        await (await startLeg(alice, axis)).wait();
        const roundId = await contract.activeRoundByPlayer(alice.address);
        const round = await contract.getRound(roundId);
        const mailbags = round.mailbags.map(Number);

        const clue = await fhevm.userDecryptEbool(round.clueHandle, contractAddress, alice);

        // Pick the 2 docks guaranteed to be clear based on the 1-bit clue
        let safeA: number;
        let safeB: number;
        if (axis === AXIS_NS) {
          // clue == true => Fog in North {0,1} => Safe is South {2,3}
          [safeA, safeB] = clue ? [2, 3] : [0, 1];
        } else {
          // clue == true => Fog in West {0,2} => Safe is East {1,3}
          [safeA, safeB] = clue ? [1, 3] : [0, 2];
        }

        await (await contract.connect(alice).commitRoute(roundId, safeA, safeB)).wait();
        const { clearFogDock, roundAfter } = await revealRound(roundId, judge);

        const expectedScore = mailbags[safeA] + mailbags[safeB];
        expect(roundAfter.hitFog).to.equal(false);
        expect(Number(roundAfter.score)).to.equal(expectedScore);
        expect(clearFogDock).to.not.equal(safeA);
        expect(clearFogDock).to.not.equal(safeB);

        // Verify deterministic audit helper matches on-chain recorded result
        const [auditedScore, auditedHitFog] = await contract.computeScore(
          mailbags,
          safeA,
          safeB,
          clearFogDock
        );
        expect(auditedScore).to.equal(roundAfter.score);
        expect(auditedHitFog).to.equal(roundAfter.hitFog);
      }
    });

    it("scores 0 on fog collision and full sum on clear gamble across risky routes", async function () {
      let sawTurnback = false;
      let sawGambleWin = false;

      // Run up to 16 gamble rounds until we observe both a fog turnback (0) and a successful gamble
      for (let i = 0; i < 16 && !(sawTurnback && sawGambleWin); i++) {
        await (await startLeg(alice, AXIS_NS)).wait();
        const roundId = await contract.activeRoundByPlayer(alice.address);
        const round = await contract.getRound(roundId);
        const mailbags = round.mailbags.map(Number);

        const clue = await fhevm.userDecryptEbool(round.clueHandle, contractAddress, alice);
        // Intentionally gamble into the foggy half: pick 1 dock from the foggy half + 1 dock from clear half
        const [dockA, dockB] = clue ? [0, 3] : [2, 1];

        await (await contract.connect(alice).commitRoute(roundId, dockA, dockB)).wait();
        const { clearFogDock, roundAfter } = await revealRound(roundId, alice);

        const collided = clearFogDock === dockA || clearFogDock === dockB;
        expect(roundAfter.hitFog).to.equal(collided);

        if (collided) {
          expect(Number(roundAfter.score)).to.equal(0);
          sawTurnback = true;
        } else {
          expect(Number(roundAfter.score)).to.equal(mailbags[dockA] + mailbags[dockB]);
          sawGambleWin = true;
        }
      }

      expect(sawTurnback, "Expected at least one fog collision turnback (0 score)").to.equal(true);
      expect(sawGambleWin, "Expected at least one successful risky gamble").to.equal(true);
    });
  });

  describe("4. Immutability, State Machine & KMS Proof Security", function () {
    it("prevents changing route after commit or reveal, duplicate active rounds, and invalid inputs", async function () {
      await (await startLeg(alice, AXIS_NS)).wait();
      const roundId = await contract.activeRoundByPlayer(alice.address);

      // Cannot start a second round while active
      await expect(
        startLeg(alice, AXIS_EW)
      ).to.be.revertedWithCustomError(contract, "ActiveRoundInProgress");

      // Cannot reveal before route commitment
      await expect(
        contract.connect(alice).revealAndScore(roundId, 0, "0x")
      ).to.be.revertedWithCustomError(contract, "InvalidRoundStatus");

      // Bob cannot commit Alice's route
      await expect(
        contract.connect(bob).commitRoute(roundId, 0, 1)
      ).to.be.revertedWithCustomError(contract, "NotRoundPlayer");

      // Invalid dock indices & duplicate docks rejected
      await expect(
        contract.connect(alice).commitRoute(roundId, 4, 1)
      ).to.be.revertedWithCustomError(contract, "InvalidDockIndex");
      await expect(
        contract.connect(alice).commitRoute(roundId, 0, 4)
      ).to.be.revertedWithCustomError(contract, "InvalidDockIndex");
      await expect(
        contract.connect(alice).commitRoute(roundId, 2, 2)
      ).to.be.revertedWithCustomError(contract, "DuplicateDockSelection");

      // Lock route legitimately
      await (await contract.connect(alice).commitRoute(roundId, 2, 3)).wait();
      const committed = await contract.getRound(roundId);
      expect(committed.status).to.equal(STATUS_COMMITTED);

      // Cannot change route after commitRoute
      await expect(
        contract.connect(alice).commitRoute(roundId, 0, 1)
      ).to.be.revertedWithCustomError(contract, "InvalidRoundStatus");

      // Reveal legitimately
      await revealRound(roundId, alice);
      const revealed = await contract.getRound(roundId);
      expect(revealed.status).to.equal(STATUS_REVEALED);

      // Cannot change route or re-reveal after completion
      await expect(
        contract.connect(alice).commitRoute(roundId, 0, 1)
      ).to.be.revertedWithCustomError(contract, "InvalidRoundStatus");
      await expect(
        contract.connect(alice).revealAndScore(roundId, 0, "0x1234")
      ).to.be.revertedWithCustomError(contract, "InvalidRoundStatus");
    });

    it("rejects forged cleartext, tampered KMS proof, and empty proof in revealAndScore", async function () {
      await (await startLeg(alice, AXIS_NS)).wait();
      const roundId = await contract.activeRoundByPlayer(alice.address);
      await (await contract.connect(alice).commitRoute(roundId, 0, 3)).wait();

      const round = await contract.getRound(roundId);
      const decrypted = await fhevm.publicDecrypt([round.fogHandle]);
      const realFogDock = Number(decrypted.clearValues[round.fogHandle]);
      const forgedFogDock = (realFogDock + 1) % 4;

      // 1) Forged cleartext value with real KMS proof MUST revert
      await expect(
        contract
          .connect(alice)
          .revealAndScore(roundId, forgedFogDock, decrypted.decryptionProof)
      ).to.be.reverted;

      // 2) Corrupted proof bytes with real cleartext MUST revert
      const proofBytes = ethers.getBytes(decrypted.decryptionProof);
      const tampered = new Uint8Array(proofBytes);
      tampered[tampered.length - 1] ^= 0xff;
      await expect(
        contract
          .connect(alice)
          .revealAndScore(roundId, realFogDock, ethers.hexlify(tampered))
      ).to.be.reverted;

      // 3) Empty proof MUST revert
      await expect(
        contract.connect(alice).revealAndScore(roundId, realFogDock, "0x")
      ).to.be.reverted;

      // 4) Out-of-range fog dock rejected cleanly
      await expect(
        contract.connect(alice).revealAndScore(roundId, 4, decrypted.decryptionProof)
      ).to.be.revertedWithCustomError(contract, "InvalidRevealedFogDock");

      // 5) Genuine cleartext + genuine proof succeeds cleanly!
      await expect(
        contract
          .connect(alice)
          .revealAndScore(roundId, realFogDock, decrypted.decryptionProof)
      ).to.emit(contract, "RoundRevealed");
    });
  });

  describe("5. Multi-Round Accumulation, Leaderboard & Gas Telemetry", function () {
    it("accumulates multi-round scores, streaks, and ranks captains on the leaderboard", async function () {
      // Alice plays 3 guaranteed-safe rounds
      let aliceExpectedTotal = 0;
      let startGas = 0n;
      let commitGas = 0n;
      let revealGas = 0n;

      for (let i = 0; i < 3; i++) {
        const sTx = await startLeg(alice, AXIS_NS);
        const sRec = await sTx.wait();
        if (i === 0) startGas = sRec.gasUsed;

        const roundId = await contract.activeRoundByPlayer(alice.address);
        const round = await contract.getRound(roundId);
        const clue = await fhevm.userDecryptEbool(round.clueHandle, contractAddress, alice);
        const [a, b] = clue ? [2, 3] : [0, 1];

        const cTx = await contract.connect(alice).commitRoute(roundId, a, b);
        const cRec = await cTx.wait();
        if (i === 0) commitGas = cRec.gasUsed;

        const { receipt, roundAfter } = await revealRound(roundId, alice);
        if (i === 0) revealGas = receipt.gasUsed;

        aliceExpectedTotal += Number(roundAfter.score);
      }

      // Bob plays 1 safe round
      await (await startLeg(bob, AXIS_EW)).wait();
      const bobRoundId = await contract.activeRoundByPlayer(bob.address);
      const bobRound = await contract.getRound(bobRoundId);
      const bobClue = await fhevm.userDecryptEbool(bobRound.clueHandle, contractAddress, bob);
      const [ba, bb] = bobClue ? [1, 3] : [0, 2];
      await (await contract.connect(bob).commitRoute(bobRoundId, ba, bb)).wait();
      const bobReveal = await revealRound(bobRoundId, bob);
      const bobExpectedTotal = Number(bobReveal.roundAfter.score);

      // Delivered mailbags ride unbanked until each captain returns to port.
      const aliceVoyage = await contract.getVoyage(alice.address);
      expect(Number(aliceVoyage.cargoAtSea)).to.equal(aliceExpectedTotal);
      expect(Number((await contract.getPlayerStats(alice.address)).totalScore)).to.equal(0);
      await expect(contract.connect(alice).bankCargo())
        .to.emit(contract, "CargoBanked")
        .withArgs(alice.address, aliceExpectedTotal, 3, aliceExpectedTotal);
      await (await contract.connect(bob).bankCargo()).wait();

      const aliceStats = await contract.getPlayerStats(alice.address);
      expect(Number(aliceStats.roundsCompleted)).to.equal(3);
      expect(Number(aliceStats.successfulDeliveries)).to.equal(3);
      expect(Number(aliceStats.fogTurnbacks)).to.equal(0);
      expect(Number(aliceStats.currentStreak)).to.equal(3);
      expect(Number(aliceStats.bestStreak)).to.equal(3);
      expect(Number(aliceStats.totalScore)).to.equal(aliceExpectedTotal);

      const leaderboard = await contract.getLeaderboard(10);
      expect(leaderboard.length).to.equal(2);
      expect(leaderboard[0].player).to.equal(alice.address);
      expect(Number(leaderboard[0].totalScore)).to.equal(aliceExpectedTotal);
      expect(leaderboard[1].player).to.equal(bob.address);
      expect(Number(leaderboard[1].totalScore)).to.equal(bobExpectedTotal);

      const recent = await contract.getRecentRoundsByPlayer(alice.address, 5);
      expect(recent.length).to.equal(3);
      expect(recent[0].status).to.equal(STATUS_REVEALED);
      expect(STATUS_NONE).to.equal(0n);
      expect(STATUS_ACTIVE).to.equal(1n);

      console.log(
        `    [Gas Telemetry - Local FHEVM Mock] startRound=${startGas.toString()} | commitRoute=${commitGas.toString()} | revealAndScore=${revealGas.toString()} | total=${(startGas + commitGas + revealGas).toString()}`
      );
    });
  });

  describe("6. Voyage Push-Your-Luck Layer", function () {
    async function playSafeLeg(signer: HardhatEthersSigner) {
      await (await contract.connect(signer).startRound(AXIS_NS)).wait();
      const roundId = await contract.activeRoundByPlayer(signer.address);
      const round = await contract.getRound(roundId);
      const clue = await fhevm.userDecryptEbool(round.clueHandle, contractAddress, signer);
      await (await contract.connect(signer).commitRoute(roundId, ...(clue ? [2, 3] : [0, 1]))).wait();
      return revealRound(roundId, signer);
    }

    it("limits each voyage to 3 sonar pings and lets blind legs sail with no clue handle", async function () {
      for (let i = 0; i < 3; i++) await playSafeLeg(alice);
      const voyage = await contract.getVoyage(alice.address);
      expect(Number(voyage.pingsUsed)).to.equal(3);
      expect(Number(voyage.legsSailed)).to.equal(3);

      await expect(contract.connect(alice).startRound(AXIS_NS)).to.be.revertedWithCustomError(
        contract,
        "NoSonarChargesLeft"
      );

      await (await contract.connect(alice).startRound(AXIS_BLIND)).wait();
      const roundId = await contract.activeRoundByPlayer(alice.address);
      const round = await contract.getRound(roundId);
      expect(round.clueHandle).to.equal(ethers.ZeroHash);
      expect(round.fogHandle).to.not.equal(ethers.ZeroHash);
      // Fog stays sealed on a blind leg too.
      let early = false;
      try {
        await fhevm.publicDecrypt([round.fogHandle]);
      } catch {
        early = true;
      }
      expect(early).to.equal(true);
    });

    it("pays blind legs 2x, sinks the whole unbanked hold on fog, and auto-banks after leg 5", async function () {
      let sawSink = false;
      let sawAutoBank = false;

      for (let attempt = 0; attempt < 40 && !(sawSink && sawAutoBank); attempt++) {
        // Bank-free voyage: 3 guaranteed sonar legs, then 2 blind legs on the two best docks.
        const before = await contract.getVoyage(alice.address);
        expect(Number(before.legsSailed)).to.equal(0);
        let hold = 0;
        for (let i = 0; i < 3; i++) hold += Number((await playSafeLeg(alice)).roundAfter.score);
        expect(Number((await contract.getVoyage(alice.address)).cargoAtSea)).to.equal(hold);

        for (let leg = 4; leg <= 5; leg++) {
          await (await contract.connect(alice).startRound(AXIS_BLIND)).wait();
          const roundId = await contract.activeRoundByPlayer(alice.address);
          const round = await contract.getRound(roundId);
          const bags = round.mailbags.map(Number);
          const order = [0, 1, 2, 3].sort((x, y) => bags[y] - bags[x]);
          await (await contract.connect(alice).commitRoute(roundId, order[0], order[1])).wait();
          const totalBefore = Number((await contract.getPlayerStats(alice.address)).totalScore);
          const { clearFogDock, roundAfter } = await revealRound(roundId, alice);

          const [auditScore, auditHit] = await contract.computeLegScore(bags, order[0], order[1], clearFogDock, true);
          expect(auditScore).to.equal(roundAfter.score);
          expect(auditHit).to.equal(roundAfter.hitFog);

          const after = await contract.getVoyage(alice.address);
          if (roundAfter.hitFog) {
            sawSink = true;
            expect(Number(roundAfter.score)).to.equal(0);
            expect(Number(after.cargoAtSea)).to.equal(0);
            expect(Number(after.legsSailed)).to.equal(0);
            expect(Number(after.pingsUsed)).to.equal(0);
            break;
          }
          expect(Number(roundAfter.score)).to.equal(2 * (bags[order[0]] + bags[order[1]]));
          hold += Number(roundAfter.score);
          if (leg === 5) {
            sawAutoBank = true;
            expect(Number(after.cargoAtSea)).to.equal(0);
            expect(Number(after.legsSailed)).to.equal(0);
            const totalAfter = Number((await contract.getPlayerStats(alice.address)).totalScore);
            expect(totalAfter - totalBefore).to.equal(hold);
          }
        }
      }
      expect(sawSink, "fog should sink a blind voyage at least once").to.equal(true);
      expect(sawAutoBank, "a voyage should survive all 5 legs at least once").to.equal(true);

      const voyage = await contract.getVoyage(alice.address);
      expect(Number(voyage.voyagesSunk)).to.be.gte(1);
      expect(Number(voyage.cargoLost)).to.be.gte(1);
      expect(Number(voyage.voyagesBanked)).to.be.gte(1);
    });

    it("refuses to bank an empty hold or a hold with a leg still at sea", async function () {
      await expect(contract.connect(alice).bankCargo()).to.be.revertedWithCustomError(contract, "NothingToBank");
      await (await contract.connect(alice).startRound(AXIS_NS)).wait();
      await expect(contract.connect(alice).bankCargo()).to.be.revertedWithCustomError(
        contract,
        "ActiveRoundInProgress"
      );
    });

    it("lets a stuck leg be abandoned before commit at the price of sinking the hold", async function () {
      await playSafeLeg(alice);
      const hold = Number((await contract.getVoyage(alice.address)).cargoAtSea);
      expect(hold).to.be.gt(0);

      await (await contract.connect(alice).startRound(AXIS_NS)).wait();
      const roundId = await contract.activeRoundByPlayer(alice.address);
      await expect(contract.connect(bob).abandonRound(roundId)).to.be.revertedWithCustomError(
        contract,
        "NotRoundPlayer"
      );
      await expect(contract.connect(alice).abandonRound(roundId))
        .to.emit(contract, "CargoSunk")
        .withArgs(alice.address, roundId, hold);

      expect(await contract.activeRoundByPlayer(alice.address)).to.equal(0n);
      const voyage = await contract.getVoyage(alice.address);
      expect(Number(voyage.cargoAtSea)).to.equal(0);
      expect(Number(voyage.pingsUsed)).to.equal(0);
      // Fog was never made publicly decryptable.
      const round = await contract.getRound(roundId);
      let sealed = false;
      try {
        await fhevm.publicDecrypt([round.fogHandle]);
      } catch {
        sealed = true;
      }
      expect(sealed).to.equal(true);

      // Committed routes cannot be abandoned (anyone can finish the reveal instead).
      await (await contract.connect(alice).startRound(AXIS_NS)).wait();
      const next = await contract.activeRoundByPlayer(alice.address);
      await (await contract.connect(alice).commitRoute(next, 0, 1)).wait();
      await expect(contract.connect(alice).abandonRound(next)).to.be.revertedWithCustomError(
        contract,
        "InvalidRoundStatus"
      );
    });
  });
});
