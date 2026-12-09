import { ethers } from "ethers";
import FogMailboatArtifact from "../abi/FogMailboat.json";
import {
  SEPOLIA_CHAIN_ID,
  computeDeterministicScore,
  evaluateRouteSelection,
  type CaptainStats,
  type DockIndex,
  type LeaderboardRow,
  type RoundReceiptRecord,
  type SonarAxis,
  type VoyageState,
} from "./game";

export const FOG_MAILBOAT_ABI = FogMailboatArtifact.abi;

export const DEFAULT_SEPOLIA_CONTRACT =
  (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined)?.trim() || "";

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

export interface RelayerSdkInstance {
  generateKeypair: () => { publicKey: string; privateKey: string };
  createEIP712: (
    publicKey: string,
    contractAddresses: string[],
    startTimestamp: number,
    durationDays: number
  ) => {
    domain: Record<string, unknown>;
    types: Record<string, Array<{ name: string; type: string }>>;
    message: Record<string, unknown>;
  };
  userDecrypt: (
    handles: Array<{ handle: string; contractAddress: string }>,
    privateKey: string,
    publicKey: string,
    signature: string,
    contractAddresses: string[],
    userAddress: string,
    startTimestamp: number,
    durationDays: number
  ) => Promise<Record<string, boolean | bigint | string | undefined>>;
  publicDecrypt: (handles: string[]) => Promise<{
    clearValues: Record<string, bigint | boolean | string | undefined>;
    abiEncodedClearValues: string;
    decryptionProof: string;
  }>;
}

interface RelayerSdkGlobal {
  initSDK: () => Promise<boolean>;
  createInstance: (config: Record<string, unknown>) => Promise<RelayerSdkInstance>;
  SepoliaConfig: Record<string, unknown>;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
    relayerSDK?: RelayerSdkGlobal;
  }
}

const RELAYER_SDK_CDN =
  "https://cdn.zama.org/relayer-sdk-js/0.4.1/relayer-sdk-js.umd.cjs";

let cachedFhevmInstance: RelayerSdkInstance | null = null;
let sdkScriptPromise: Promise<RelayerSdkGlobal> | null = null;

function loadRelayerSdkScript(): Promise<RelayerSdkGlobal> {
  if (window.relayerSDK) {
    return Promise.resolve(window.relayerSDK);
  }
  if (sdkScriptPromise) {
    return sdkScriptPromise;
  }
  sdkScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = RELAYER_SDK_CDN;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onload = () => {
      if (window.relayerSDK) {
        resolve(window.relayerSDK);
      } else {
        reject(new Error("Relayer SDK loaded but window.relayerSDK was not found."));
      }
    };
    script.onerror = () => {
      sdkScriptPromise = null;
      reject(
        new Error(
          "Could not load FHEVM Relayer SDK from CDN. Check network access or use Simulation Preview."
        )
      );
    };
    document.head.appendChild(script);
  });
  return sdkScriptPromise;
}

// Public Sepolia RPC for relayer-SDK reads. Some wallets' built-in RPCs (e.g. Rabby) return
// empty eth_call results to the SDK, so the instance reads through a public node instead.
export const SEPOLIA_PUBLIC_RPC =
  (import.meta.env.VITE_SEPOLIA_RPC_URL as string | undefined)?.trim() ||
  "https://ethereum-sepolia-rpc.publicnode.com";

export async function getSepoliaFhevmInstance(
  _eip1193Provider?: Eip1193Provider
): Promise<RelayerSdkInstance> {
  if (cachedFhevmInstance) return cachedFhevmInstance;
  const sdk = await loadRelayerSdkScript();
  await sdk.initSDK();
  cachedFhevmInstance = await sdk.createInstance({
    ...sdk.SepoliaConfig,
    network: SEPOLIA_PUBLIC_RPC,
  });
  return cachedFhevmInstance;
}

export interface WalletConnection {
  address: string;
  chainId: number;
  provider: ethers.BrowserProvider;
  signer: ethers.Signer;
}

export async function connectSepoliaWallet(): Promise<WalletConnection> {
  if (!window.ethereum) {
    throw new Error(
      "No EVM wallet detected (MetaMask / Rabby). Install a wallet or play in Simulation Preview mode."
    );
  }

  let provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  let network = await provider.getNetwork();

  if (Number(network.chainId) !== SEPOLIA_CHAIN_ID) {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0xaa36a7" }],
      });
      // Recreate BrowserProvider after chain switch to avoid ethers v6 NETWORK_ERROR
      provider = new ethers.BrowserProvider(window.ethereum);
      network = await provider.getNetwork();
    } catch {
      throw new Error(
        "Please switch your wallet network to Ethereum Sepolia (Chain ID 11155111)."
      );
    }
  }

  if (Number(network.chainId) !== SEPOLIA_CHAIN_ID) {
    throw new Error(
      `Wallet is still on chain ${network.chainId.toString()}; switch to Ethereum Sepolia (11155111).`
    );
  }

  const signer = await provider.getSigner();
  const address = await signer.getAddress();

  return {
    address,
    chainId: Number(network.chainId),
    provider,
    signer,
  };
}

export function getFogMailboatContract(
  contractAddress: string,
  signerOrProvider: ethers.Signer | ethers.Provider
): ethers.Contract {
  if (!ethers.isAddress(contractAddress)) {
    throw new Error("Enter a valid deployed Sepolia FogMailboat contract address (0x...).");
  }
  return new ethers.Contract(
    ethers.getAddress(contractAddress),
    FOG_MAILBOAT_ABI,
    signerOrProvider
  );
}

export async function startRoundLive(
  contract: ethers.Contract,
  axis: SonarAxis
): Promise<{
  roundId: number;
  playerRoundIndex: number;
  mailbags: [number, number, number, number];
  fogHandle: string;
  clueHandle: string;
  txHash: string;
  gasUsed: number;
  latencyMs: number;
}> {
  const t0 = performance.now();
  const tx = await contract.startRound(axis);
  const receipt = await tx.wait();
  const latencyMs = Math.round(performance.now() - t0);

  let parsedEvent: ethers.LogDescription | null = null;
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === "RoundStarted") {
        parsedEvent = parsed;
        break;
      }
    } catch {
      // ignore non-matching logs
    }
  }

  if (!parsedEvent) {
    throw new Error("RoundStarted event not found in transaction receipt.");
  }

  const mailbags = Array.from(parsedEvent.args.mailbags).map(Number) as [
    number,
    number,
    number,
    number,
  ];

  return {
    roundId: Number(parsedEvent.args.roundId),
    playerRoundIndex: Number(parsedEvent.args.playerRoundIndex),
    mailbags,
    fogHandle: String(parsedEvent.args.fogHandle),
    clueHandle: String(parsedEvent.args.clueHandle),
    txHash: receipt.hash,
    gasUsed: Number(receipt.gasUsed),
    latencyMs,
  };
}

export function parseDecryptedBoolValue(
  raw: boolean | bigint | string | undefined,
  handle: string
): boolean {
  if (raw === undefined || raw === null) {
    throw new Error(
      `Relayer returned no decrypted clue value for handle ${handle}. Check ACL permissions or retry.`
    );
  }
  if (raw === true || raw === 1n || raw === "1" || raw === "true") return true;
  if (raw === false || raw === 0n || raw === "0" || raw === "false") return false;
  throw new Error(`Unexpected decrypted 1-bit clue value (${String(raw)}) for handle ${handle}.`);
}

export function parseDecryptedDockIndex(
  raw: bigint | boolean | string | undefined,
  handle: string
): DockIndex {
  if (raw === undefined || raw === null || typeof raw === "boolean") {
    throw new Error(
      `Relayer returned no valid fog dock index for handle ${handle}. Confirm commitRoute() completed first.`
    );
  }
  const numeric = Number(raw);
  if (!Number.isInteger(numeric) || numeric < 0 || numeric > 3) {
    throw new Error(
      `Decrypted fog dock index out of range (${String(raw)}) for handle ${handle}.`
    );
  }
  return numeric as DockIndex;
}

/**
 * Core EIP-712 user-decrypt call isolated for deterministic unit testing.
 * Strictly passes numeric `startTimestamp` and `durationDays` required by @zama-fhe/relayer-sdk@0.4.1.
 */
export async function executeUserDecryptClue(
  instance: RelayerSdkInstance,
  contractAddress: string,
  clueHandle: string,
  signer: Pick<ethers.Signer, "getAddress" | "signTypedData">
): Promise<{ clue: boolean; latencyMs: number }> {
  if (!ethers.isAddress(contractAddress)) {
    throw new Error("Invalid FogMailboat contract address for user decryption.");
  }

  const normalizedContract = ethers.getAddress(contractAddress);
  const t0 = performance.now();
  const keypair = instance.generateKeypair();
  const startTimestamp: number = Math.floor(Date.now() / 1000);
  const durationDays: number = 1;
  const contractAddresses = [normalizedContract];

  const eip712 = instance.createEIP712(
    keypair.publicKey,
    contractAddresses,
    startTimestamp,
    durationDays
  );

  const userAddress = ethers.getAddress(await signer.getAddress());
  const typesWithoutDomain = { ...eip712.types };
  delete typesWithoutDomain.EIP712Domain;

  const signature = await signer.signTypedData(
    eip712.domain as ethers.TypedDataDomain,
    typesWithoutDomain,
    eip712.message
  );

  const results = await instance.userDecrypt(
    [{ handle: clueHandle, contractAddress: normalizedContract }],
    keypair.privateKey,
    keypair.publicKey,
    signature.replace(/^0x/, ""),
    contractAddresses,
    userAddress,
    startTimestamp,
    durationDays
  );

  const raw = results[clueHandle];
  const clue = parseDecryptedBoolValue(raw, clueHandle);

  return {
    clue,
    latencyMs: Math.round(performance.now() - t0),
  };
}

export async function userDecryptClueLive(
  contractAddress: string,
  clueHandle: string,
  signer: ethers.Signer
): Promise<{ clue: boolean; latencyMs: number }> {
  if (!window.ethereum) {
    throw new Error("Wallet provider missing for EIP-712 clue decryption.");
  }
  const instance = await getSepoliaFhevmInstance(window.ethereum);
  return executeUserDecryptClue(instance, contractAddress, clueHandle, signer);
}

export async function commitRouteLive(
  contract: ethers.Contract,
  roundId: number,
  dockA: DockIndex,
  dockB: DockIndex
): Promise<{ txHash: string; gasUsed: number; latencyMs: number }> {
  const t0 = performance.now();
  const tx = await contract.commitRoute(roundId, dockA, dockB);
  const receipt = await tx.wait();
  return {
    txHash: receipt.hash,
    gasUsed: Number(receipt.gasUsed),
    latencyMs: Math.round(performance.now() - t0),
  };
}

/** Gives up a leg before its route is committed. Costs the whole unbanked hold. */
export async function abandonRoundLive(
  contract: ethers.Contract,
  roundId: number
): Promise<{ txHash: string; gasUsed: number }> {
  const tx = await contract.abandonRound(roundId);
  const receipt = await tx.wait();
  return { txHash: receipt.hash, gasUsed: Number(receipt.gasUsed) };
}

/** Ends the voyage on-chain and moves the unbanked hold into totalScore. */
export async function bankCargoLive(
  contract: ethers.Contract
): Promise<{ txHash: string; gasUsed: number; latencyMs: number }> {
  const t0 = performance.now();
  const tx = await contract.bankCargo();
  const receipt = await tx.wait();
  return {
    txHash: receipt.hash,
    gasUsed: Number(receipt.gasUsed),
    latencyMs: Math.round(performance.now() - t0),
  };
}

export async function revealAndScoreLive(
  contract: ethers.Contract,
  roundId: number,
  fogHandle: string
): Promise<{
  clearFogDock: DockIndex;
  decryptionProof: string;
  score: number;
  hitFog: boolean;
  publicDecryptLatencyMs: number;
  txHash: string;
  gasUsed: number;
  revealLatencyMs: number;
}> {
  if (!window.ethereum) {
    throw new Error("Wallet provider missing for public decryption.");
  }

  const tPub = performance.now();
  const instance = await getSepoliaFhevmInstance(window.ethereum);
  const decrypted = await instance.publicDecrypt([fogHandle]);
  const publicDecryptLatencyMs = Math.round(performance.now() - tPub);

  const clearFogDock = parseDecryptedDockIndex(decrypted.clearValues[fogHandle], fogHandle);
  const decryptionProof = decrypted.decryptionProof;
  if (!decryptionProof || decryptionProof === "0x") {
    throw new Error("Relayer returned an empty KMS decryptionProof bundle.");
  }

  const tRev = performance.now();
  const tx = await contract.revealAndScore(roundId, clearFogDock, decryptionProof);
  const receipt = await tx.wait();
  const revealLatencyMs = Math.round(performance.now() - tRev);

  let parsedEvent: ethers.LogDescription | null = null;
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === "RoundRevealed") {
        parsedEvent = parsed;
        break;
      }
    } catch {
      // ignore non-matching logs
    }
  }

  if (!parsedEvent) {
    throw new Error("RoundRevealed event not found in revealAndScore transaction receipt.");
  }

  return {
    clearFogDock,
    decryptionProof,
    score: Number(parsedEvent.args.score),
    hitFog: Boolean(parsedEvent.args.hitFog),
    publicDecryptLatencyMs,
    txHash: receipt.hash,
    gasUsed: Number(receipt.gasUsed),
    revealLatencyMs,
  };
}

export interface OnChainRoundView {
  id: bigint;
  player: string;
  playerRoundIndex: bigint;
  sonarAxis: bigint;
  status: bigint;
  mailbags: readonly (bigint | number)[];
  dockA: bigint | number;
  dockB: bigint | number;
  revealedFogDock: bigint | number;
  score: bigint | number;
  hitFog: boolean;
  startedAt: bigint;
  committedAt: bigint;
  revealedAt: bigint;
  fogHandle: string;
  clueHandle: string;
}

/**
 * Reconstructs a frontend RoundReceiptRecord from an on-chain FogMailboat.RoundView
 * so players can safely resume Active / RouteCommitted rounds or inspect past Revealed rounds after reload.
 */
export function roundViewToReceipt(raw: OnChainRoundView): RoundReceiptRecord {
  const statusNum = Number(raw.status);
  const blindLeg = Number(raw.sonarAxis) === 2;
  const phase =
    statusNum === 1
      ? blindLeg
        ? "planning"
        : "clue_sealed"
      : statusNum === 2
      ? "committed"
      : statusNum === 3
      ? "revealed"
      : "idle";

  const mailbags = Array.from(raw.mailbags).map(Number) as [
    number,
    number,
    number,
    number,
  ];
  const sonarAxis = Number(raw.sonarAxis) as SonarAxis;
  const dockARaw = Number(raw.dockA);
  const dockBRaw = Number(raw.dockB);
  const dockA: DockIndex | null = dockARaw <= 3 ? (dockARaw as DockIndex) : null;
  const dockB: DockIndex | null = dockBRaw <= 3 ? (dockBRaw as DockIndex) : null;

  const fogRaw = Number(raw.revealedFogDock);
  const revealedFogDock: DockIndex | null =
    statusNum === 3 && fogRaw <= 3 ? (fogRaw as DockIndex) : null;

  const score = statusNum === 3 ? Number(raw.score) : null;
  const hitFog = statusNum === 3 ? Boolean(raw.hitFog) : null;

  let auditVerified = false;
  let routeKind = null;
  if (
    statusNum === 3 &&
    dockA !== null &&
    dockB !== null &&
    revealedFogDock !== null &&
    score !== null &&
    hitFog !== null
  ) {
    const check = computeDeterministicScore(mailbags, dockA, dockB, revealedFogDock, blindLeg);
    auditVerified = check.score === score && check.hitFog === hitFog;
    const derivedClue = blindLeg
      ? null
      : sonarAxis === 0
      ? revealedFogDock < 2
      : revealedFogDock === 0 || revealedFogDock === 2;
    routeKind = evaluateRouteSelection(mailbags, sonarAxis, derivedClue, dockA, dockB).kind;
  }

  return {
    roundId: Number(raw.id),
    mode: "sepolia",
    player: raw.player,
    playerRoundIndex: Number(raw.playerRoundIndex),
    mailbags,
    sonarAxis,
    phase,
    fogHandle: String(raw.fogHandle),
    clueHandle: String(raw.clueHandle),
    decryptedClue: null,
    dockA,
    dockB,
    routeKind,
    revealedFogDock,
    decryptionProofPreview: statusNum === 3 ? "on-chain KMS verified" : null,
    score,
    hitFog,
    auditVerified,
    startStep: {
      txHash: null,
      gasUsed: null,
      latencyMs: 0,
      signatures: 0,
      timestamp: Number(raw.startedAt) * 1000,
    },
    clueStep: null,
    commitStep:
      statusNum >= 2
        ? {
            txHash: null,
            gasUsed: null,
            latencyMs: 0,
            signatures: 0,
            timestamp: Number(raw.committedAt) * 1000,
          }
        : null,
    publicDecryptLatencyMs: null,
    revealStep:
      statusNum === 3
        ? {
            txHash: null,
            gasUsed: null,
            latencyMs: 0,
            signatures: 0,
            timestamp: Number(raw.revealedAt) * 1000,
          }
        : null,
  };
}

export async function fetchLiveStatsAndLeaderboard(
  contract: ethers.Contract,
  playerAddress: string
): Promise<{
  stats: CaptainStats;
  nextHarbor: [number, number, number, number];
  leaderboard: LeaderboardRow[];
  activeRound: RoundReceiptRecord | null;
  recentRevealedRounds: RoundReceiptRecord[];
  voyage: VoyageState;
}> {
  const [rawStats, rawHarbor, rawBoard, activeRoundId, rawRecent, rawVoyage] = await Promise.all([
    contract.getPlayerStats(playerAddress),
    contract.previewNextHarbor(playerAddress),
    contract.getLeaderboard(10),
    contract.activeRoundByPlayer(playerAddress),
    contract.getRecentRoundsByPlayer(playerAddress, 20),
    contract.getVoyage(playerAddress),
  ]);

  const voyage: VoyageState = {
    legsSailed: Number(rawVoyage.legsSailed),
    pingsUsed: Number(rawVoyage.pingsUsed),
    cargoAtSea: Number(rawVoyage.cargoAtSea),
    voyagesBanked: Number(rawVoyage.voyagesBanked),
    voyagesSunk: Number(rawVoyage.voyagesSunk),
    cargoLost: Number(rawVoyage.cargoLost),
    bestVoyage: Number(rawVoyage.bestVoyage),
  };

  const stats: CaptainStats = {
    roundsCompleted: Number(rawStats.roundsCompleted),
    successfulDeliveries: Number(rawStats.successfulDeliveries),
    fogTurnbacks: Number(rawStats.fogTurnbacks),
    totalScore: Number(rawStats.totalScore),
    bestRoundScore: Number(rawStats.bestRoundScore),
    currentStreak: Number(rawStats.currentStreak),
    bestStreak: Number(rawStats.bestStreak),
  };

  const nextHarbor = Array.from(rawHarbor).map(Number) as [
    number,
    number,
    number,
    number,
  ];

  const leaderboard: LeaderboardRow[] = rawBoard.map(
    (entry: {
      player: string;
      totalScore: bigint;
      roundsCompleted: bigint;
      successfulDeliveries: bigint;
      bestRoundScore: bigint;
      bestStreak: bigint;
    }) => ({
      player: entry.player,
      totalScore: Number(entry.totalScore),
      roundsCompleted: Number(entry.roundsCompleted),
      successfulDeliveries: Number(entry.successfulDeliveries),
      bestRoundScore: Number(entry.bestRoundScore),
      bestStreak: Number(entry.bestStreak),
      isCurrentPlayer: entry.player.toLowerCase() === playerAddress.toLowerCase(),
    })
  );

  const recentRecords = (rawRecent as OnChainRoundView[]).map(roundViewToReceipt);
  const recentRevealedRounds = recentRecords.filter((r) => r.phase === "revealed");

  let activeRound: RoundReceiptRecord | null = null;
  const activeIdNum = Number(activeRoundId);
  if (activeIdNum > 0) {
    const foundInRecent = recentRecords.find((r) => r.roundId === activeIdNum);
    if (foundInRecent) {
      activeRound = foundInRecent;
    } else {
      const rawActive = (await contract.getRound(activeRoundId)) as OnChainRoundView;
      activeRound = roundViewToReceipt(rawActive);
    }
  }

  return { stats, nextHarbor, leaderboard, activeRound, recentRevealedRounds, voyage };
}
