import {
  computeDeterministicScore,
  evaluateRouteSelection,
  isBlindAxis,
  previewHarbor,
  type CaptainStats,
  type DockIndex,
  type LeaderboardRow,
  type RoundReceiptRecord,
  type SonarAxis,
} from "./game";

export const PREVIEW_CAPTAIN_ADDRESS = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";

// Benchmark gas measurements captured from Hardhat FHEVM test suite (FogMailboat.test.ts)
export const BENCHMARK_GAS = {
  startRound: 457_709,
  commitRoute: 77_620,
  revealAndScore: 114_988,
};

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return (
    "0x" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

function drawSecureDock(): DockIndex {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const arr = new Uint8Array(1);
    crypto.getRandomValues(arr);
    return (arr[0] % 4) as DockIndex;
  }
  return Math.floor(Math.random() * 4) as DockIndex;
}

export interface PreviewSecretState {
  roundId: number;
  secretFogDock: DockIndex;
}

export function createPreviewRound(
  roundId: number,
  playerRoundIndex: number,
  axis: SonarAxis
): { receipt: RoundReceiptRecord; secret: PreviewSecretState } {
  const mailbags = previewHarbor(PREVIEW_CAPTAIN_ADDRESS, playerRoundIndex);
  const secretFogDock = drawSecureDock();

  // Simulated handles mirror FHEVM 32-byte ciphertext handles (type byte embedded).
  // A blind leg has no clue ciphertext at all (handle 0), exactly like the contract.
  const blind = isBlindAxis(axis);
  const fogHandle = randomHex(32);
  const clueHandle = blind ? "0x" + "00".repeat(32) : randomHex(32);

  const gasJitter = Math.floor(Math.random() * 14_000) - 7_000;

  const receipt: RoundReceiptRecord = {
    roundId,
    mode: "preview",
    player: PREVIEW_CAPTAIN_ADDRESS,
    playerRoundIndex,
    mailbags,
    sonarAxis: axis,
    phase: blind ? "planning" : "clue_sealed",
    fogHandle,
    clueHandle,
    decryptedClue: null,
    dockA: null,
    dockB: null,
    routeKind: null,
    revealedFogDock: null,
    decryptionProofPreview: null,
    score: null,
    hitFog: null,
    auditVerified: false,
    startStep: {
      txHash: randomHex(32),
      gasUsed: BENCHMARK_GAS.startRound + gasJitter,
      latencyMs: 320 + Math.floor(Math.random() * 160),
      signatures: 0,
      timestamp: Date.now(),
    },
    clueStep: null,
    commitStep: null,
    publicDecryptLatencyMs: null,
    revealStep: null,
  };

  return { receipt, secret: { roundId, secretFogDock } };
}

export function decryptPreviewClue(
  receipt: RoundReceiptRecord,
  secret: PreviewSecretState
): RoundReceiptRecord {
  const clue =
    receipt.sonarAxis === 0
      ? secret.secretFogDock < 2
      : secret.secretFogDock === 0 || secret.secretFogDock === 2;

  return {
    ...receipt,
    phase: "planning",
    decryptedClue: clue,
    clueStep: {
      txHash: null,
      gasUsed: 0,
      latencyMs: 240 + Math.floor(Math.random() * 190),
      signatures: 1,
      timestamp: Date.now(),
    },
  };
}

export function commitPreviewRoute(
  receipt: RoundReceiptRecord,
  dockA: DockIndex,
  dockB: DockIndex
): RoundReceiptRecord {
  const evalResult = evaluateRouteSelection(
    receipt.mailbags,
    receipt.sonarAxis,
    receipt.decryptedClue,
    dockA,
    dockB
  );

  return {
    ...receipt,
    phase: "committed",
    dockA,
    dockB,
    routeKind: evalResult.kind,
    commitStep: {
      txHash: randomHex(32),
      gasUsed: BENCHMARK_GAS.commitRoute + Math.floor(Math.random() * 400),
      latencyMs: 260 + Math.floor(Math.random() * 150),
      signatures: 0,
      timestamp: Date.now(),
    },
  };
}

export function revealPreviewRound(
  receipt: RoundReceiptRecord,
  secret: PreviewSecretState
): RoundReceiptRecord {
  if (receipt.dockA === null || receipt.dockB === null) {
    throw new Error("Cannot reveal round before locking a 2-dock route.");
  }

  const { score, hitFog } = computeDeterministicScore(
    receipt.mailbags,
    receipt.dockA,
    receipt.dockB,
    secret.secretFogDock,
    isBlindAxis(receipt.sonarAxis)
  );

  return {
    ...receipt,
    phase: "revealed",
    revealedFogDock: secret.secretFogDock,
    decryptionProofPreview: randomHex(66),
    score,
    hitFog,
    auditVerified: true,
    publicDecryptLatencyMs: 290 + Math.floor(Math.random() * 180),
    revealStep: {
      txHash: randomHex(32),
      gasUsed: BENCHMARK_GAS.revealAndScore + Math.floor(Math.random() * 1800),
      latencyMs: 280 + Math.floor(Math.random() * 140),
      signatures: 0,
      timestamp: Date.now(),
    },
  };
}

export function buildPreviewLeaderboard(currentStats: CaptainStats): LeaderboardRow[] {
  const benchmarks: LeaderboardRow[] = [
    {
      player: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
      label: "Harbor Benchmark · Safe Pilot",
      totalScore: 18,
      roundsCompleted: 4,
      successfulDeliveries: 4,
      bestRoundScore: 6,
      bestStreak: 4,
    },
    {
      player: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
      label: "Harbor Benchmark · Fog Runner",
      totalScore: 24,
      roundsCompleted: 5,
      successfulDeliveries: 3,
      bestRoundScore: 9,
      bestStreak: 2,
    },
    {
      player: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
      label: "Harbor Benchmark · Tide Watcher",
      totalScore: 12,
      roundsCompleted: 3,
      successfulDeliveries: 2,
      bestRoundScore: 7,
      bestStreak: 2,
    },
    {
      player: PREVIEW_CAPTAIN_ADDRESS,
      label: "You (Preview Captain)",
      totalScore: currentStats.totalScore,
      roundsCompleted: currentStats.roundsCompleted,
      successfulDeliveries: currentStats.successfulDeliveries,
      bestRoundScore: currentStats.bestRoundScore,
      bestStreak: currentStats.bestStreak,
      isCurrentPlayer: true,
    },
  ];

  return benchmarks.sort(
    (a, b) => b.totalScore - a.totalScore || b.bestRoundScore - a.bestRoundScore
  );
}
