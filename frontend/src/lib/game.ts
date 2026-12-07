import { ethers } from "ethers";

export const OFFICIAL_DISCLAIMER =
  "This project is not audited, endorsed or operated by Zama. Use at your own risk.";

export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_EXPLORER_URL = "https://sepolia.etherscan.io";

export type DockIndex = 0 | 1 | 2 | 3;
export type SonarAxis = 0 | 1; // 0 = NorthSouth, 1 = EastWest
export type AppMode = "preview" | "sepolia";
export type RoundPhase = "idle" | "clue_sealed" | "planning" | "committed" | "revealed";

export interface DockMeta {
  index: DockIndex;
  code: "NW" | "NE" | "SW" | "SE";
  name: string;
  subtitle: string;
  halfNS: "north" | "south";
  halfEW: "west" | "east";
  svgX: number;
  svgY: number;
}

export const DOCKS: readonly DockMeta[] = [
  {
    index: 0,
    code: "NW",
    name: "North Wharf",
    subtitle: "Outer Jetty",
    halfNS: "north",
    halfEW: "west",
    svgX: 155,
    svgY: 122,
  },
  {
    index: 1,
    code: "NE",
    name: "Beacon Pier",
    subtitle: "Signal Point",
    halfNS: "north",
    halfEW: "east",
    svgX: 445,
    svgY: 122,
  },
  {
    index: 2,
    code: "SW",
    name: "Salt Quay",
    subtitle: "Inner Breakwater",
    halfNS: "south",
    halfEW: "west",
    svgX: 155,
    svgY: 318,
  },
  {
    index: 3,
    code: "SE",
    name: "Tide Basin",
    subtitle: "Custom House",
    halfNS: "south",
    halfEW: "east",
    svgX: 445,
    svgY: 318,
  },
] as const;

export const HARBOR_ARCHETYPES: readonly [number, number, number, number][] = [
  [5, 1, 1, 2],
  [6, 1, 2, 3],
  [5, 2, 1, 3],
  [6, 2, 1, 2],
  [7, 1, 2, 2],
  [5, 1, 2, 4],
  [6, 3, 1, 2],
  [7, 2, 1, 3],
];

function rotateChart(
  base: readonly [number, number, number, number],
  rotation: number
): [number, number, number, number] {
  if (rotation === 0) return [base[0], base[1], base[2], base[3]];
  if (rotation === 1) return [base[1], base[0], base[3], base[2]];
  if (rotation === 2) return [base[2], base[3], base[0], base[1]];
  return [base[3], base[2], base[1], base[0]];
}

/**
 * Mirrors FogMailboat.previewHarbor(address, uint32) bit-for-bit.
 */
export function previewHarbor(
  playerAddress: string,
  playerRoundIndex: number
): [number, number, number, number] {
  if (playerRoundIndex === 0) {
    return [5, 1, 1, 2];
  }
  const normalizedAddr = ethers.isAddress(playerAddress)
    ? ethers.getAddress(playerAddress)
    : "0x000000000000000000000000000000000000dEaD";
  const salt = BigInt(ethers.solidityPackedKeccak256(["address"], [normalizedAddr]));
  const archetypeOffset = Number(salt % 7n);
  const rotOffset = Number((salt >> 8n) % 3n);
  const archetypeIdx = (archetypeOffset + playerRoundIndex) % 8;
  const rotation = (rotOffset + playerRoundIndex) % 4;
  return rotateChart(HARBOR_ARCHETYPES[archetypeIdx], rotation);
}

export function getHalfDocks(
  axis: SonarAxis,
  clue: boolean
): {
  foggedHalf: [DockIndex, DockIndex];
  clearHalf: [DockIndex, DockIndex];
  foggedLabel: string;
  clearLabel: string;
} {
  if (axis === 0) {
    return clue
      ? {
          foggedHalf: [0, 1],
          clearHalf: [2, 3],
          foggedLabel: "NORTH (NW / NE)",
          clearLabel: "SOUTH (SW / SE)",
        }
      : {
          foggedHalf: [2, 3],
          clearHalf: [0, 1],
          foggedLabel: "SOUTH (SW / SE)",
          clearLabel: "NORTH (NW / NE)",
        };
  }
  return clue
    ? {
        foggedHalf: [0, 2],
        clearHalf: [1, 3],
        foggedLabel: "WEST (NW / SW)",
        clearLabel: "EAST (NE / SE)",
      }
    : {
        foggedHalf: [1, 3],
        clearHalf: [0, 2],
        foggedLabel: "EAST (NE / SE)",
        clearLabel: "WEST (NW / SW)",
      };
}

export interface ClueStrategySummary {
  foggedHalf: [DockIndex, DockIndex];
  clearHalf: [DockIndex, DockIndex];
  foggedLabel: string;
  clearLabel: string;
  safePair: [DockIndex, DockIndex];
  safeScore: number;
  bestGamblePair: [DockIndex, DockIndex];
  bestGambleReward: number;
  bestGambleEv: number;
}

export function analyzeClueOptions(
  mailbags: readonly [number, number, number, number],
  axis: SonarAxis,
  clue: boolean
): ClueStrategySummary {
  const { foggedHalf, clearHalf, foggedLabel, clearLabel } = getHalfDocks(axis, clue);
  const safePair: [DockIndex, DockIndex] = [...clearHalf];
  const safeScore = mailbags[safePair[0]] + mailbags[safePair[1]];

  // Best gamble takes 1 dock from the foggy half + 1 dock from the clear half (50% chance)
  const bestFogDock =
    mailbags[foggedHalf[0]] >= mailbags[foggedHalf[1]] ? foggedHalf[0] : foggedHalf[1];
  const bestClearDock =
    mailbags[clearHalf[0]] >= mailbags[clearHalf[1]] ? clearHalf[0] : clearHalf[1];

  const bestGamblePair: [DockIndex, DockIndex] = [bestFogDock, bestClearDock];
  const bestGambleReward = mailbags[bestFogDock] + mailbags[bestClearDock];
  const bestGambleEv = bestGambleReward * 0.5;

  return {
    foggedHalf,
    clearHalf,
    foggedLabel,
    clearLabel,
    safePair,
    safeScore,
    bestGamblePair,
    bestGambleReward,
    bestGambleEv,
  };
}

export interface AxisPreviewSummary {
  axis: SonarAxis;
  label: string;
  splitDescription: string;
  branchA: { clueLabel: string; safeScore: number; gambleReward: number; gambleEv: number };
  branchB: { clueLabel: string; safeScore: number; gambleReward: number; gambleEv: number };
  expectedOptimalEv: number;
}

export function analyzeAxisPreview(
  mailbags: readonly [number, number, number, number],
  axis: SonarAxis
): AxisPreviewSummary {
  const optTrue = analyzeClueOptions(mailbags, axis, true);
  const optFalse = analyzeClueOptions(mailbags, axis, false);
  const bestTrue = Math.max(optTrue.safeScore, optTrue.bestGambleEv);
  const bestFalse = Math.max(optFalse.safeScore, optFalse.bestGambleEv);

  return {
    axis,
    label: axis === 0 ? "North / South Sweep" : "East / West Sweep",
    splitDescription:
      axis === 0 ? "Separates {NW, NE} vs {SW, SE}" : "Separates {NW, SW} vs {NE, SE}",
    branchA: {
      clueLabel: optTrue.foggedLabel,
      safeScore: optTrue.safeScore,
      gambleReward: optTrue.bestGambleReward,
      gambleEv: optTrue.bestGambleEv,
    },
    branchB: {
      clueLabel: optFalse.foggedLabel,
      safeScore: optFalse.safeScore,
      gambleReward: optFalse.bestGambleReward,
      gambleEv: optFalse.bestGambleEv,
    },
    expectedOptimalEv: (bestTrue + bestFalse) / 2,
  };
}

export type RouteRiskKind = "SAFE" | "GAMBLE" | "RECKLESS";

export interface RouteEvaluation {
  kind: RouteRiskKind;
  successProbability: number;
  potentialScore: number;
  expectedValue: number;
  summary: string;
}

export function evaluateRouteSelection(
  mailbags: readonly [number, number, number, number],
  axis: SonarAxis,
  clue: boolean,
  dockA: DockIndex,
  dockB: DockIndex
): RouteEvaluation {
  const { foggedHalf } = getHalfDocks(axis, clue);
  const aInFog = foggedHalf.includes(dockA);
  const bInFog = foggedHalf.includes(dockB);
  const potentialScore = mailbags[dockA] + mailbags[dockB];

  if (!aInFog && !bInFog) {
    return {
      kind: "SAFE",
      successProbability: 1,
      potentialScore,
      expectedValue: potentialScore,
      summary: `Guaranteed ${potentialScore} mailbags (both docks in clear channel)`,
    };
  }
  if (aInFog && bInFog) {
    return {
      kind: "RECKLESS",
      successProbability: 0,
      potentialScore,
      expectedValue: 0,
      summary: "Guaranteed fog collision — 1 of these 2 docks is definitely closed!",
    };
  }
  return {
    kind: "GAMBLE",
    successProbability: 0.5,
    potentialScore,
    expectedValue: potentialScore * 0.5,
    summary: `50% for ${potentialScore} mailbags, 50% fog turnback (0) · EV ${(
      potentialScore * 0.5
    ).toFixed(1)}`,
  };
}

export function computeDeterministicScore(
  mailbags: readonly [number, number, number, number],
  dockA: DockIndex,
  dockB: DockIndex,
  clearFogDock: DockIndex
): { score: number; hitFog: boolean } {
  const hitFog = clearFogDock === dockA || clearFogDock === dockB;
  return {
    hitFog,
    score: hitFog ? 0 : mailbags[dockA] + mailbags[dockB],
  };
}

export interface StepTelemetry {
  txHash: string | null;
  gasUsed: number | null;
  latencyMs: number;
  signatures: number;
  timestamp: number;
}

export interface RoundReceiptRecord {
  roundId: number;
  mode: AppMode;
  player: string;
  playerRoundIndex: number;
  mailbags: [number, number, number, number];
  sonarAxis: SonarAxis;
  phase: RoundPhase;
  fogHandle: string;
  clueHandle: string;
  decryptedClue: boolean | null;
  dockA: DockIndex | null;
  dockB: DockIndex | null;
  routeKind: RouteRiskKind | null;
  revealedFogDock: DockIndex | null;
  decryptionProofPreview: string | null;
  score: number | null;
  hitFog: boolean | null;
  auditVerified: boolean;
  startStep: StepTelemetry;
  clueStep: StepTelemetry | null;
  commitStep: StepTelemetry | null;
  publicDecryptLatencyMs: number | null;
  revealStep: StepTelemetry | null;
}

export interface CaptainStats {
  roundsCompleted: number;
  successfulDeliveries: number;
  fogTurnbacks: number;
  totalScore: number;
  bestRoundScore: number;
  currentStreak: number;
  bestStreak: number;
}

export interface LeaderboardRow {
  player: string;
  label?: string;
  totalScore: number;
  roundsCompleted: number;
  successfulDeliveries: number;
  bestRoundScore: number;
  bestStreak: number;
  isCurrentPlayer?: boolean;
}

export function shortHex(hex: string | null | undefined, start = 8, end = 6): string {
  if (!hex) return "—";
  if (hex.length <= start + end + 2) return hex;
  return `${hex.slice(0, start)}…${hex.slice(-end)}`;
}
