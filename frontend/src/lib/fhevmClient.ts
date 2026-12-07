import { ethers } from "ethers";
import FogMailboatArtifact from "../abi/FogMailboat.json";
import {
  SEPOLIA_CHAIN_ID,
  type CaptainStats,
  type DockIndex,
  type LeaderboardRow,
  type SonarAxis,
} from "./game";

export const FOG_MAILBOAT_ABI = FogMailboatArtifact.abi;

export const DEFAULT_SEPOLIA_CONTRACT =
  (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined)?.trim() || "";

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

interface RelayerSdkInstance {
  generateKeypair: () => { publicKey: string; privateKey: string };
  createEIP712: (
    publicKey: string,
    contractAddresses: string[],
    startTimestamp: string,
    durationDays: string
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
    startTimestamp: string,
    durationDays: string
  ) => Promise<Record<string, boolean | bigint | string>>;
  publicDecrypt: (handles: string[]) => Promise<{
    clearValues: Record<string, bigint | boolean | string>;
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

export async function getSepoliaFhevmInstance(
  eip1193Provider: Eip1193Provider
): Promise<RelayerSdkInstance> {
  if (cachedFhevmInstance) return cachedFhevmInstance;
  const sdk = await loadRelayerSdkScript();
  await sdk.initSDK();
  cachedFhevmInstance = await sdk.createInstance({
    ...sdk.SepoliaConfig,
    network: eip1193Provider,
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

  const provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  let network = await provider.getNetwork();

  if (Number(network.chainId) !== SEPOLIA_CHAIN_ID) {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0xaa36a7" }],
      });
      network = await provider.getNetwork();
    } catch {
      throw new Error("Please switch your wallet network to Ethereum Sepolia (Chain ID 11155111).");
    }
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
  return new ethers.Contract(contractAddress, FOG_MAILBOAT_ABI, signerOrProvider);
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

export async function userDecryptClueLive(
  contractAddress: string,
  clueHandle: string,
  signer: ethers.Signer
): Promise<{ clue: boolean; latencyMs: number }> {
  if (!window.ethereum) {
    throw new Error("Wallet provider missing for EIP-712 clue decryption.");
  }

  const t0 = performance.now();
  const instance = await getSepoliaFhevmInstance(window.ethereum);
  const keypair = instance.generateKeypair();
  const startTimestamp = Math.floor(Date.now() / 1000).toString();
  const durationDays = "1";
  const contractAddresses = [contractAddress];
  const eip712 = instance.createEIP712(
    keypair.publicKey,
    contractAddresses,
    startTimestamp,
    durationDays
  );

  const userAddress = await signer.getAddress();
  const typesWithoutDomain = { ...eip712.types };
  delete typesWithoutDomain.EIP712Domain;

  const signature = await signer.signTypedData(
    eip712.domain as ethers.TypedDataDomain,
    typesWithoutDomain,
    eip712.message
  );

  const results = await instance.userDecrypt(
    [{ handle: clueHandle, contractAddress }],
    keypair.privateKey,
    keypair.publicKey,
    signature.replace(/^0x/, ""),
    contractAddresses,
    userAddress,
    startTimestamp,
    durationDays
  );

  const raw = results[clueHandle];
  const clue = raw === true || raw === 1n || raw === "1" || raw === "true";

  return {
    clue,
    latencyMs: Math.round(performance.now() - t0),
  };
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

  const clearFogDock = Number(decrypted.clearValues[fogHandle]) as DockIndex;
  const decryptionProof = decrypted.decryptionProof;

  const tRev = performance.now();
  const tx = await contract.revealAndScore(roundId, clearFogDock, decryptionProof);
  const receipt = await tx.wait();
  const revealLatencyMs = Math.round(performance.now() - tRev);

  let score = 0;
  let hitFog = false;
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === "RoundRevealed") {
        score = Number(parsed.args.score);
        hitFog = Boolean(parsed.args.hitFog);
        break;
      }
    } catch {
      // ignore non-matching logs
    }
  }

  return {
    clearFogDock,
    decryptionProof,
    score,
    hitFog,
    publicDecryptLatencyMs,
    txHash: receipt.hash,
    gasUsed: Number(receipt.gasUsed),
    revealLatencyMs,
  };
}

export async function fetchLiveStatsAndLeaderboard(
  contract: ethers.Contract,
  playerAddress: string
): Promise<{
  stats: CaptainStats;
  nextHarbor: [number, number, number, number];
  leaderboard: LeaderboardRow[];
}> {
  const [rawStats, rawHarbor, rawBoard] = await Promise.all([
    contract.getPlayerStats(playerAddress),
    contract.previewNextHarbor(playerAddress),
    contract.getLeaderboard(10),
  ]);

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

  return { stats, nextHarbor, leaderboard };
}
