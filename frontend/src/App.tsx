import { useMemo, useState } from "react";
import {
  Anchor,
  Compass,
  EyeOff,
  Flame,
  HelpCircle,
  KeyRound,
  Lock,
  Radio,
  RotateCcw,
  ShieldCheck,
  Ship,
  Sparkles,
  Trophy,
  Wallet,
} from "lucide-react";
import { HarborChart } from "./components/HarborChart";
import { ReceiptExplorer } from "./components/ReceiptExplorer";
import { HowFheWorksModal } from "./components/HowFheWorksModal";
import {
  DOCKS,
  AXIS_BLIND,
  INITIAL_VOYAGE,
  OFFICIAL_DISCLAIMER,
  SONAR_CHARGES,
  VOYAGE_LEGS,
  applyLegResult,
  bankVoyage,
  consumePing,
  isBlindAxis,
  SEPOLIA_EXPLORER_URL,
  analyzeAxisPreview,
  analyzeClueOptions,
  computeDeterministicScore,
  evaluateRouteSelection,
  previewHarbor,
  shortHex,
  type AppMode,
  type CaptainStats,
  type DockIndex,
  type LeaderboardRow,
  type RoundPhase,
  type RoundReceiptRecord,
  type SonarAxis,
  type VoyageEvent,
  type VoyageState,
} from "./lib/game";
import {
  PREVIEW_CAPTAIN_ADDRESS,
  buildPreviewLeaderboard,
  commitPreviewRoute,
  createPreviewRound,
  decryptPreviewClue,
  revealPreviewRound,
  type PreviewSecretState,
} from "./lib/simulationEngine";
import {
  DEFAULT_SEPOLIA_CONTRACT,
  abandonRoundLive,
  bankCargoLive,
  commitRouteLive,
  connectSepoliaWallet,
  fetchLiveStatsAndLeaderboard,
  getFogMailboatContract,
  revealAndScoreLive,
  startRoundLive,
  userDecryptClueLive,
  type WalletConnection,
} from "./lib/fhevmClient";

const INITIAL_STATS: CaptainStats = {
  roundsCompleted: 0,
  successfulDeliveries: 0,
  fogTurnbacks: 0,
  totalScore: 0,
  bestRoundScore: 0,
  currentStreak: 0,
  bestStreak: 0,
};

type RightTab = "receipt" | "log" | "leaderboard";

export function App() {
  const [mode, setMode] = useState<AppMode>("preview");
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>("receipt");

  // Sepolia live wallet + contract config
  const [wallet, setWallet] = useState<WalletConnection | null>(null);
  const [sepoliaContractAddress, setSepoliaContractAddress] = useState<string>(
    DEFAULT_SEPOLIA_CONTRACT
  );
  const [liveLeaderboard, setLiveLeaderboard] = useState<LeaderboardRow[]>([]);
  const [liveNextHarbor, setLiveNextHarbor] = useState<[number, number, number, number]>([
    5, 1, 1, 2,
  ]);
  const [liveStats, setLiveStats] = useState<CaptainStats>(INITIAL_STATS);

  // Preview state (strictly isolated from Sepolia live state)
  const [previewRoundCounter, setPreviewRoundCounter] = useState(1);
  const [previewStats, setPreviewStats] = useState<CaptainStats>(INITIAL_STATS);
  const [previewSecret, setPreviewSecret] = useState<PreviewSecretState | null>(null);
  const [previewActiveReceipt, setPreviewActiveReceipt] =
    useState<RoundReceiptRecord | null>(null);
  const [previewSelectedReceiptId, setPreviewSelectedReceiptId] = useState<number | null>(null);
  const [previewHistory, setPreviewHistory] = useState<RoundReceiptRecord[]>([]);
  const [previewSelectedDocks, setPreviewSelectedDocks] = useState<DockIndex[]>([]);

  // Live Sepolia round & history state (strictly isolated from Preview state)
  const [liveActiveReceipt, setLiveActiveReceipt] = useState<RoundReceiptRecord | null>(null);
  const [liveSelectedReceiptId, setLiveSelectedReceiptId] = useState<number | null>(null);
  const [liveHistory, setLiveHistory] = useState<RoundReceiptRecord[]>([]);
  const [liveSelectedDocks, setLiveSelectedDocks] = useState<DockIndex[]>([]);

  const [sonarAxis, setSonarAxis] = useState<SonarAxis>(0);

  // UI feedback
  const [previewVoyage, setPreviewVoyage] = useState<VoyageState>(INITIAL_VOYAGE);
  const [liveVoyage, setLiveVoyage] = useState<VoyageState>(INITIAL_VOYAGE);
  // Outcome of the last revealed leg (continue / sunk / auto-banked), or a manual bank.
  const [lastVoyageEvent, setLastVoyageEvent] = useState<VoyageEvent | null>(null);

  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentStats = mode === "preview" ? previewStats : liveStats;
  const currentVoyage = mode === "preview" ? previewVoyage : liveVoyage;
  const pingsLeft = SONAR_CHARGES - currentVoyage.pingsUsed;
  const activeReceipt = mode === "preview" ? previewActiveReceipt : liveActiveReceipt;
  const setActiveReceipt =
    mode === "preview" ? setPreviewActiveReceipt : setLiveActiveReceipt;
  const selectedReceiptId =
    mode === "preview" ? previewSelectedReceiptId : liveSelectedReceiptId;
  const setSelectedReceiptId =
    mode === "preview" ? setPreviewSelectedReceiptId : setLiveSelectedReceiptId;
  const voyageHistory = mode === "preview" ? previewHistory : liveHistory;
  const selectedDocks = mode === "preview" ? previewSelectedDocks : liveSelectedDocks;
  const setSelectedDocks =
    mode === "preview" ? setPreviewSelectedDocks : setLiveSelectedDocks;

  const activePhase: RoundPhase = activeReceipt?.phase ?? "idle";

  const currentMailbags: [number, number, number, number] = useMemo(() => {
    if (activeReceipt) return activeReceipt.mailbags;
    if (mode === "sepolia") return liveNextHarbor;
    return previewHarbor(PREVIEW_CAPTAIN_ADDRESS, previewStats.roundsCompleted);
  }, [activeReceipt, mode, liveNextHarbor, previewStats.roundsCompleted]);

  const nsPreview = useMemo(() => analyzeAxisPreview(currentMailbags, 0), [currentMailbags]);
  const ewPreview = useMemo(() => analyzeAxisPreview(currentMailbags, 1), [currentMailbags]);

  const clueStrategy = useMemo(() => {
    if (!activeReceipt || activeReceipt.decryptedClue === null || isBlindAxis(activeReceipt.sonarAxis)) {
      return null;
    }
    return analyzeClueOptions(
      activeReceipt.mailbags,
      activeReceipt.sonarAxis,
      activeReceipt.decryptedClue
    );
  }, [activeReceipt]);

  const routeEval = useMemo(() => {
    if (
      !activeReceipt ||
      (activeReceipt.decryptedClue === null && !isBlindAxis(activeReceipt.sonarAxis)) ||
      selectedDocks.length !== 2
    ) {
      return null;
    }
    return evaluateRouteSelection(
      activeReceipt.mailbags,
      activeReceipt.sonarAxis,
      activeReceipt.decryptedClue,
      selectedDocks[0],
      selectedDocks[1]
    );
  }, [activeReceipt, selectedDocks]);

  const inspectedReceipt = useMemo(() => {
    if (selectedReceiptId !== null) {
      const fromHistory = voyageHistory.find((r) => r.roundId === selectedReceiptId);
      if (fromHistory) return fromHistory;
      if (activeReceipt?.roundId === selectedReceiptId) return activeReceipt;
    }
    return activeReceipt ?? voyageHistory[0] ?? null;
  }, [selectedReceiptId, voyageHistory, activeReceipt]);

  const leaderboardRows = useMemo(() => {
    if (mode === "sepolia") return liveLeaderboard;
    return buildPreviewLeaderboard(previewStats);
  }, [mode, liveLeaderboard, previewStats]);

  const handleModeChange = (nextMode: AppMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setErrorMsg(null);
  };

  const applySyncedLiveState = (synced: Awaited<ReturnType<typeof fetchLiveStatsAndLeaderboard>>) => {
    setLiveStats(synced.stats);
    setLiveNextHarbor(synced.nextHarbor);
    setLiveLeaderboard(synced.leaderboard);
    setLiveVoyage(synced.voyage);

    // Merge on-chain revealed rounds without clobbering richer tx-hash receipts from this session
    setLiveHistory((prev) => {
      const existingById = new Map(prev.map((r) => [r.roundId, r]));
      const merged: RoundReceiptRecord[] = synced.recentRevealedRounds.map((onChainRec) => {
        const localRich = existingById.get(onChainRec.roundId);
        return localRich && localRich.revealStep?.txHash ? localRich : onChainRec;
      });
      for (const localRec of prev) {
        if (!merged.some((m) => m.roundId === localRec.roundId)) {
          merged.push(localRec);
        }
      }
      return merged.sort((a, b) => b.roundId - a.roundId);
    });

    // Resume any in-progress Active / RouteCommitted round so reload never softlocks the wallet
    if (synced.activeRound) {
      setLiveActiveReceipt((prev) => {
        if (
          prev &&
          prev.roundId === synced.activeRound?.roundId &&
          prev.phase === synced.activeRound.phase
        ) {
          return prev;
        }
        return synced.activeRound;
      });
      setLiveSelectedReceiptId(synced.activeRound.roundId);
      setSonarAxis(synced.activeRound.sonarAxis);
      if (
        synced.activeRound.phase === "committed" &&
        synced.activeRound.dockA !== null &&
        synced.activeRound.dockB !== null
      ) {
        setLiveSelectedDocks([synced.activeRound.dockA, synced.activeRound.dockB]);
      } else {
        setLiveSelectedDocks([]);
      }
    }
  };

  const handleConnectWallet = async () => {
    setErrorMsg(null);
    setBusyLabel("Connecting Sepolia wallet…");
    try {
      const conn = await connectSepoliaWallet();
      setWallet(conn);
      if (sepoliaContractAddress) {
        const contract = getFogMailboatContract(sepoliaContractAddress, conn.signer);
        const synced = await fetchLiveStatsAndLeaderboard(contract, conn.address);
        applySyncedLiveState(synced);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to connect wallet.");
    } finally {
      setBusyLabel(null);
    }
  };

  const handleSyncSepoliaContract = async () => {
    if (!wallet) {
      await handleConnectWallet();
      return;
    }
    setErrorMsg(null);
    setBusyLabel("Syncing contract state on Sepolia…");
    try {
      const contract = getFogMailboatContract(sepoliaContractAddress, wallet.signer);
      const synced = await fetchLiveStatsAndLeaderboard(contract, wallet.address);
      applySyncedLiveState(synced);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to read Sepolia contract.");
    } finally {
      setBusyLabel(null);
    }
  };

  const handleStartRound = async () => {
    setErrorMsg(null);
    setSelectedDocks([]);
    setRightTab("receipt");
    setLastVoyageEvent(null);
    const blindLeg = isBlindAxis(sonarAxis);
    if (!blindLeg && pingsLeft <= 0) {
      setErrorMsg("No sonar charges left this voyage. Sail blind for 2x, or bank your hold.");
      return;
    }

    if (mode === "preview") {
      setPreviewVoyage((v) => consumePing(v, sonarAxis));
      setBusyLabel("Casting on-chain FHE.randEuint8(4) fog…");
      await new Promise((r) => setTimeout(r, 240));
      const { receipt, secret } = createPreviewRound(
        previewRoundCounter,
        previewStats.roundsCompleted,
        sonarAxis
      );
      setPreviewRoundCounter((c) => c + 1);
      setPreviewSecret(secret);
      setActiveReceipt(receipt);
      setSelectedReceiptId(receipt.roundId);
      setBusyLabel(null);
      return;
    }

    // Live Sepolia FHEVM mode
    try {
      if (!wallet) throw new Error("Connect your Sepolia wallet first.");
      if (!sepoliaContractAddress) {
        throw new Error("Enter the deployed Sepolia FogMailboat contract address.");
      }
      setBusyLabel(
        blindLeg ? "Tx 1/3 · Sailing blind: startRound() on Sepolia…" : "Tx 1/3 · Submitting startRound() on Sepolia…"
      );
      const contract = getFogMailboatContract(sepoliaContractAddress, wallet.signer);
      const res = await startRoundLive(contract, sonarAxis);
      setLiveVoyage((v) => consumePing(v, sonarAxis));
      const receipt: RoundReceiptRecord = {
        roundId: res.roundId,
        mode: "sepolia",
        player: wallet.address,
        playerRoundIndex: res.playerRoundIndex,
        mailbags: res.mailbags,
        sonarAxis,
        phase: blindLeg ? "planning" : "clue_sealed",
        fogHandle: res.fogHandle,
        clueHandle: res.clueHandle,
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
          txHash: res.txHash,
          gasUsed: res.gasUsed,
          latencyMs: res.latencyMs,
          signatures: 0,
          timestamp: Date.now(),
        },
        clueStep: null,
        commitStep: null,
        publicDecryptLatencyMs: null,
        revealStep: null,
      };
      setActiveReceipt(receipt);
      setSelectedReceiptId(receipt.roundId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "startRound transaction failed.");
    } finally {
      setBusyLabel(null);
    }
  };

  const handleDecryptClue = async () => {
    if (!activeReceipt) return;
    setErrorMsg(null);

    if (mode === "preview") {
      if (!previewSecret) return;
      setBusyLabel("Requesting EIP-712 private user decryption (1 bit)…");
      await new Promise((r) => setTimeout(r, 260));
      const updated = decryptPreviewClue(activeReceipt, previewSecret);
      setActiveReceipt(updated);
      setBusyLabel(null);
      return;
    }

    try {
      if (!wallet) throw new Error("Wallet disconnected.");
      setBusyLabel("Sign EIP-712 in wallet to decrypt your 1-bit sonar clue…");
      const { clue, latencyMs } = await userDecryptClueLive(
        sepoliaContractAddress,
        activeReceipt.clueHandle,
        wallet.signer
      );
      setActiveReceipt({
        ...activeReceipt,
        phase: "planning",
        decryptedClue: clue,
        clueStep: {
          txHash: null,
          gasUsed: 0,
          latencyMs,
          signatures: 1,
          timestamp: Date.now(),
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "User decryption failed.");
    } finally {
      setBusyLabel(null);
    }
  };

  const handleToggleDock = (dock: DockIndex) => {
    if (activePhase !== "planning") return;
    setSelectedDocks((prev) => {
      if (prev.includes(dock)) {
        return prev.filter((d) => d !== dock);
      }
      if (prev.length >= 2) {
        return [prev[1], dock];
      }
      return [...prev, dock];
    });
  };

  const handleCommitRoute = async () => {
    if (!activeReceipt || selectedDocks.length !== 2) return;
    setErrorMsg(null);
    const [dockA, dockB] = selectedDocks;

    if (mode === "preview") {
      setBusyLabel("Tx 2/3 · Locking route & unlocking KMS public decrypt…");
      await new Promise((r) => setTimeout(r, 240));
      const updated = commitPreviewRoute(activeReceipt, dockA, dockB);
      setActiveReceipt(updated);
      setBusyLabel(null);
      return;
    }

    try {
      if (!wallet) throw new Error("Wallet disconnected.");
      setBusyLabel("Tx 2/3 · Locking 2-dock route on Sepolia…");
      const contract = getFogMailboatContract(sepoliaContractAddress, wallet.signer);
      const res = await commitRouteLive(contract, activeReceipt.roundId, dockA, dockB);
      const evaluated = evaluateRouteSelection(
        activeReceipt.mailbags,
        activeReceipt.sonarAxis,
        activeReceipt.decryptedClue,
        dockA,
        dockB
      );

      setActiveReceipt({
        ...activeReceipt,
        phase: "committed",
        dockA,
        dockB,
        routeKind: evaluated.kind,
        commitStep: {
          txHash: res.txHash,
          gasUsed: res.gasUsed,
          latencyMs: res.latencyMs,
          signatures: 0,
          timestamp: Date.now(),
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "commitRoute failed.");
    } finally {
      setBusyLabel(null);
    }
  };

  const handleRevealAndScore = async () => {
    if (!activeReceipt) return;
    setErrorMsg(null);

    if (mode === "preview") {
      if (!previewSecret) return;
      setBusyLabel("Tx 3/3 · Verifying KMS signature & scoring round…");
      await new Promise((r) => setTimeout(r, 280));
      const finalReceipt = revealPreviewRound(activeReceipt, previewSecret);
      setPreviewActiveReceipt(finalReceipt);
      setPreviewHistory((prev) => [finalReceipt, ...prev]);
      setPreviewSelectedReceiptId(finalReceipt.roundId);

      const legScore = finalReceipt.score ?? 0;
      const legHitFog = Boolean(finalReceipt.hitFog);
      const voyageEvent = applyLegResult(previewVoyage, legScore, legHitFog);
      setPreviewVoyage(voyageEvent.voyage);
      setLastVoyageEvent(voyageEvent);
      const bankedNow = voyageEvent.kind === "banked" ? voyageEvent.banked : 0;

      setPreviewStats((prev) => {
        const score = legScore;
        const hitFog = legHitFog;
        const nextStreak = hitFog ? 0 : prev.currentStreak + 1;
        return {
          roundsCompleted: prev.roundsCompleted + 1,
          successfulDeliveries: prev.successfulDeliveries + (hitFog ? 0 : 1),
          fogTurnbacks: prev.fogTurnbacks + (hitFog ? 1 : 0),
          totalScore: prev.totalScore + bankedNow,
          bestRoundScore: Math.max(prev.bestRoundScore, score),
          currentStreak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
        };
      });
      setBusyLabel(null);
      return;
    }

    try {
      if (!wallet) throw new Error("Wallet disconnected.");
      setBusyLabel("Fetching KMS public proof & submitting Tx 3/3 revealAndScore()…");
      const contract = getFogMailboatContract(sepoliaContractAddress, wallet.signer);
      const res = await revealAndScoreLive(
        contract,
        activeReceipt.roundId,
        activeReceipt.fogHandle
      );

      const auditCheck =
        activeReceipt.dockA !== null && activeReceipt.dockB !== null
          ? computeDeterministicScore(
              activeReceipt.mailbags,
              activeReceipt.dockA,
              activeReceipt.dockB,
              res.clearFogDock,
              isBlindAxis(activeReceipt.sonarAxis)
            )
          : null;

      const finalReceipt: RoundReceiptRecord = {
        ...activeReceipt,
        phase: "revealed",
        revealedFogDock: res.clearFogDock,
        decryptionProofPreview: res.decryptionProof,
        score: res.score,
        hitFog: res.hitFog,
        auditVerified:
          auditCheck !== null &&
          auditCheck.score === res.score &&
          auditCheck.hitFog === res.hitFog,
        publicDecryptLatencyMs: res.publicDecryptLatencyMs,
        revealStep: {
          txHash: res.txHash,
          gasUsed: res.gasUsed,
          latencyMs: res.revealLatencyMs,
          signatures: 0,
          timestamp: Date.now(),
        },
      };

      setLiveActiveReceipt(finalReceipt);
      setLiveHistory((prev) => [
        finalReceipt,
        ...prev.filter((r) => r.roundId !== finalReceipt.roundId),
      ]);
      setLiveSelectedReceiptId(finalReceipt.roundId);

      setLastVoyageEvent(applyLegResult(liveVoyage, res.score, res.hitFog));
      const synced = await fetchLiveStatsAndLeaderboard(contract, wallet.address);
      setLiveStats(synced.stats);
      setLiveNextHarbor(synced.nextHarbor);
      setLiveLeaderboard(synced.leaderboard);
      setLiveVoyage(synced.voyage);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "revealAndScore failed.");
    } finally {
      setBusyLabel(null);
    }
  };

  const handlePrepareNextRound = () => {
    setActiveReceipt(null);
    setSelectedDocks([]);
    setErrorMsg(null);
    setLastVoyageEvent(null);
    if (currentVoyage.pingsUsed >= SONAR_CHARGES) setSonarAxis(AXIS_BLIND);
    else if (isBlindAxis(sonarAxis)) setSonarAxis(0);
  };

  // Escape hatch when the clue cannot be decrypted (relayer outage). Same cost as hitting fog.
  const handleAbandonLeg = async () => {
    if (!activeReceipt) return;
    setErrorMsg(null);
    const lostEvent = applyLegResult(currentVoyage, 0, true);
    if (mode === "preview") {
      setPreviewVoyage(lostEvent.voyage);
      setPreviewActiveReceipt(null);
      setPreviewSelectedDocks([]);
      setPreviewStats((prev) => ({
        ...prev,
        roundsCompleted: prev.roundsCompleted + 1,
        fogTurnbacks: prev.fogTurnbacks + 1,
        currentStreak: 0,
      }));
      setLastVoyageEvent(lostEvent);
      setSonarAxis(0);
      return;
    }
    try {
      if (!wallet) throw new Error("Connect your Sepolia wallet first.");
      setBusyLabel("Abandoning leg · abandonRound() on Sepolia…");
      const contract = getFogMailboatContract(sepoliaContractAddress, wallet.signer);
      await abandonRoundLive(contract, activeReceipt.roundId);
      setLiveActiveReceipt(null);
      setLiveSelectedDocks([]);
      setLastVoyageEvent(lostEvent);
      setSonarAxis(0);
      applySyncedLiveState(await fetchLiveStatsAndLeaderboard(contract, wallet.address));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "abandonRound failed.");
    } finally {
      setBusyLabel(null);
    }
  };

  const handleBankCargo = async () => {
    if (currentVoyage.cargoAtSea <= 0) return;
    setErrorMsg(null);

    if (mode === "preview") {
      const event = bankVoyage(previewVoyage);
      setPreviewVoyage(event.voyage);
      setPreviewStats((prev) => ({ ...prev, totalScore: prev.totalScore + event.banked }));
      setPreviewActiveReceipt(null);
      setPreviewSelectedDocks([]);
      setLastVoyageEvent(event);
      setSonarAxis(0);
      return;
    }

    try {
      if (!wallet) throw new Error("Connect your Sepolia wallet first.");
      setBusyLabel("Returning to port · bankCargo() on Sepolia…");
      const contract = getFogMailboatContract(sepoliaContractAddress, wallet.signer);
      await bankCargoLive(contract);
      const event = bankVoyage(liveVoyage);
      setLiveActiveReceipt(null);
      setLiveSelectedDocks([]);
      setLastVoyageEvent(event);
      setSonarAxis(0);
      applySyncedLiveState(await fetchLiveStatsAndLeaderboard(contract, wallet.address));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "bankCargo failed.");
    } finally {
      setBusyLabel(null);
    }
  };

  const handleResetPreview = () => {
    setPreviewActiveReceipt(null);
    setPreviewSelectedReceiptId(null);
    setPreviewHistory([]);
    setPreviewSelectedDocks([]);
    setPreviewStats(INITIAL_STATS);
    setPreviewVoyage(INITIAL_VOYAGE);
    setLastVoyageEvent(null);
    setSonarAxis(0);
    setPreviewRoundCounter(1);
    setPreviewSecret(null);
    setErrorMsg(null);
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Nautical Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1c3449] bg-[#08131d]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#d9a441]/50 bg-[#132638] text-[#f2c96b] shadow-[0_0_24px_rgba(217,164,65,0.16)]">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-semibold tracking-tight text-[#f5efe6] sm:text-xl">
                  Fog Mailboat
                </h1>
                <span className="rounded-md border border-[#2a4a66] bg-[#0e2234] px-1.5 py-0.5 font-mono-code text-[10px] uppercase tracking-wider text-[#7dd3fc]">
                  FHEVM
                </span>
              </div>
              <p className="text-[11px] text-[#8ba7bf]">
                Confidential Harbor Delivery · Hidden Fog &amp; 1-Bit Sonar Strategy
              </p>
            </div>
          </div>

          {/* Mode Switcher + Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl border border-[#213b52] bg-[#0b1b29] p-1 text-xs"
              role="tablist"
              aria-label="Execution Mode"
            >
              <button
                onClick={() => handleModeChange("preview")}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  mode === "preview"
                    ? "bg-[#d9a441] text-[#08131d] shadow-sm"
                    : "text-[#93aec5] hover:text-white"
                }`}
              >
                Simulation Preview
              </button>
              <button
                onClick={() => handleModeChange("sepolia")}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  mode === "sepolia"
                    ? "bg-emerald-500 text-[#051a14] shadow-sm"
                    : "text-[#93aec5] hover:text-white"
                }`}
              >
                Sepolia FHEVM Live
              </button>
            </div>

            <button
              onClick={() => setShowHowItWorks(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#24425c] bg-[#0d1f30] px-3 py-2 text-xs font-medium text-[#c5d7e6] transition hover:border-[#38bdf8]/60 hover:text-white"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#38bdf8]" />
              <span className="hidden sm:inline">Why FHE?</span>
            </button>

            {mode === "sepolia" && (
              <button
                onClick={handleConnectWallet}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span>{wallet ? shortHex(wallet.address, 6, 4) : "Connect Sepolia"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mode Transparency Banner */}
        <div
          className={`border-t px-4 py-1.5 text-center font-mono-code text-[11px] ${
            mode === "preview"
              ? "border-amber-500/20 bg-amber-500/10 text-amber-200"
              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          {mode === "preview" ? (
            <span>
              LOCAL SIMULATION PREVIEW · Instant browser mirror of{" "}
              <code className="text-amber-100">FogMailboat.sol</code> (real Hardhat FHEVM gas
              benchmarks, no wallet needed). Switch to{" "}
              <button
                onClick={() => handleModeChange("sepolia")}
                className="underline decoration-amber-300/60 underline-offset-2 hover:text-white"
              >
                Sepolia FHEVM Live
              </button>{" "}
              for on-chain wallet transactions.
            </span>
          ) : (
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2">
              <span>SEPOLIA FHEVM LIVE (Chain 11155111) · Contract:</span>
              <input
                type="text"
                value={sepoliaContractAddress}
                onChange={(e) => setSepoliaContractAddress(e.target.value.trim())}
                placeholder="0x... deployed FogMailboat address"
                className="w-72 rounded border border-emerald-500/35 bg-[#07141e] px-2 py-0.5 text-[11px] text-emerald-100 placeholder:text-[#5c7890] focus:border-emerald-400 focus:outline-none"
              />
              <button
                onClick={handleSyncSepoliaContract}
                className="rounded border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[11px] text-emerald-100 hover:bg-emerald-500/30"
              >
                Sync Contract
              </button>
              {sepoliaContractAddress && (
                <a
                  href={`${SEPOLIA_EXPLORER_URL}/address/${sepoliaContractAddress}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline hover:text-white"
                >
                  Etherscan ↗
                </a>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main Command Bridge */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Harbor Chart + Interactive Action Deck */}
        <section className="space-y-4 lg:col-span-7">
          <HarborChart
            mailbags={currentMailbags}
            phase={activePhase}
            sonarAxis={activeReceipt ? activeReceipt.sonarAxis : sonarAxis}
            decryptedClue={activeReceipt?.decryptedClue ?? null}
            selectedDocks={
              activePhase === "committed" || activePhase === "revealed"
                ? activeReceipt?.dockA !== null &&
                  activeReceipt?.dockB !== null &&
                  activeReceipt
                  ? [activeReceipt.dockA, activeReceipt.dockB]
                  : selectedDocks
                : selectedDocks
            }
            revealedFogDock={activeReceipt?.revealedFogDock ?? null}
            hitFog={activeReceipt?.hitFog ?? null}
            onToggleDock={handleToggleDock}
          />

          {/* Error Banner */}
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Contextual Captain Action Deck */}
          <div className="rounded-2xl border border-[#233f57] bg-[#0c1c2b]/95 p-5 shadow-lg">
            {/* Step Progress Pill Strip */}
            <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono-code">
              {[
                { key: "idle", label: "1. Sonar & Fog" },
                {
                  key: "clue_sealed",
                  label:
                    activeReceipt && isBlindAxis(activeReceipt.sonarAxis) ? "2. No Clue (Blind)" : "2. 1-Bit Clue",
                },
                { key: "planning", label: "3. Lock Route" },
                { key: "committed", label: "4. KMS Verify" },
              ].map((s, idx) => {
                const order = ["idle", "clue_sealed", "planning", "committed", "revealed"];
                const currentIdx = order.indexOf(activePhase);
                const isDone = currentIdx > idx;
                const isNow = currentIdx === idx;
                return (
                  <span
                    key={s.key}
                    className={`rounded-full px-2.5 py-0.5 ${
                      isNow
                        ? "border border-[#d9a441] bg-[#d9a441]/15 text-[#f7d887]"
                        : isDone
                        ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border border-[#1d3449] bg-[#091521] text-[#6d89a1]"
                    }`}
                  >
                    {isDone ? "✓ " : ""}
                    {s.label}
                  </span>
                );
              })}
            </div>

            {/* STAGE 0: Pick Sonar Axis & Start Round */}
            {activePhase === "idle" && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#f5efe6]">
                    Leg {currentVoyage.legsSailed + 1} of {VOYAGE_LEGS} · Ping or Sail Blind?
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#9cb4c9]">
                    Each leg, 1 dock is secretly closed by fog via{" "}
                    <code className="font-mono-code text-[#7dd3fc]">FHE.randEuint8(4)</code>. A
                    sonar ping reveals only <strong className="text-[#f3ede2]">1 bit</strong> (which
                    half holds the fog), encrypted for your wallet alone. You get{" "}
                    <strong className="text-[#f3ede2]">{SONAR_CHARGES} pings per voyage</strong>.
                    Delivered mailbags ride in your hold until you return to port.{" "}
                    <strong className="text-rose-200">Hit the fog and the whole hold sinks.</strong>
                  </p>
                </div>

                {lastVoyageEvent && lastVoyageEvent.kind !== "continue" && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                      lastVoyageEvent.kind === "sunk"
                        ? "border-rose-500/40 bg-rose-950/35 text-rose-100"
                        : "border-emerald-500/40 bg-emerald-950/30 text-emerald-100"
                    }`}
                  >
                    {lastVoyageEvent.kind === "sunk"
                      ? `Leg abandoned: the ${lastVoyageEvent.lost}-bag hold is lost. New voyage, ${SONAR_CHARGES} fresh pings.`
                      : `Back in port: +${lastVoyageEvent.banked} mailbags banked. New voyage, ${SONAR_CHARGES} fresh pings.`}
                  </div>
                )}

                {/* Voyage HUD */}
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#1f3950] bg-[#091521] p-2.5 text-center font-mono-code text-[11px]">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#7c99b2]">Hold at sea</div>
                    <div className="mt-0.5 text-lg font-bold text-[#f2c96b]">{currentVoyage.cargoAtSea}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#7c99b2]">Sonar pings</div>
                    <div className="mt-0.5 text-lg font-bold text-[#7dd3fc]" aria-label={`${pingsLeft} pings left`}>
                      {"●".repeat(Math.max(pingsLeft, 0))}
                      <span className="text-[#2a4a66]">{"●".repeat(SONAR_CHARGES - Math.max(pingsLeft, 0))}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#7c99b2]">Leg</div>
                    <div className="mt-0.5 text-lg font-bold text-[#f3ede2]">
                      {currentVoyage.legsSailed + 1}/{VOYAGE_LEGS}
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  {[nsPreview, ewPreview].map((opt) => {
                    const active = sonarAxis === opt.axis;
                    const noCharge = pingsLeft <= 0;
                    return (
                      <button
                        key={opt.axis}
                        onClick={() => setSonarAxis(opt.axis)}
                        disabled={noCharge}
                        className={`rounded-xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          active
                            ? "border-[#d9a441] bg-[#1a2b3b] shadow-[0_0_20px_rgba(217,164,65,0.14)]"
                            : "border-[#1f3950] bg-[#0a1724] hover:border-[#345978]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-[#f5efe6]">
                            {opt.label}
                          </span>
                          <span className="font-mono-code text-[11px] text-[#7dd3fc]">
                            {noCharge ? "no pings" : "1 ping"}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#8ba7bf]">
                          {opt.splitDescription}
                        </div>
                        <div className="mt-2.5 space-y-1 border-t border-[#1d3549] pt-2 font-mono-code text-[10.5px] text-[#9eb8ce]">
                          <div>
                            If {opt.branchA.clueLabel.split(" ")[0]}: Safe {opt.branchA.safeScore}{" "}
                            vs Gamble {opt.branchA.gambleReward}
                          </div>
                          <div>
                            If {opt.branchB.clueLabel.split(" ")[0]}: Safe {opt.branchB.safeScore}{" "}
                            vs Gamble {opt.branchB.gambleReward}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  <button
                    onClick={() => setSonarAxis(AXIS_BLIND)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      isBlindAxis(sonarAxis)
                        ? "border-rose-400 bg-[#2a1720] shadow-[0_0_20px_rgba(244,63,94,0.16)]"
                        : "border-[#1f3950] bg-[#0a1724] hover:border-[#6b3a4a]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-[#f5efe6]">
                        <EyeOff className="h-3.5 w-3.5 text-rose-300" /> Sail Blind
                      </span>
                      <span className="font-mono-code text-[11px] text-rose-200">2x</span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#8ba7bf]">No ping, no clue. Saves a charge.</div>
                    <div className="mt-2.5 border-t border-[#1d3549] pt-2 font-mono-code text-[10.5px] text-[#d9b3bd]">
                      Any 2 docks clear half the time. Pays double.
                    </div>
                  </button>
                </div>

                <button
                  onClick={handleStartRound}
                  disabled={busyLabel !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#d9a441] px-5 py-3.5 text-sm font-semibold text-[#08131d] shadow-[0_10px_28px_rgba(217,164,65,0.28)] transition hover:bg-[#e8b959] disabled:opacity-60"
                >
                  <Radio className="h-4 w-4" />
                  <span>
                    {busyLabel ??
                      (isBlindAxis(sonarAxis)
                        ? `Sail Leg ${currentVoyage.legsSailed + 1} Blind · Cast Encrypted Fog (Tx 1/3)`
                        : `Ping & Sail Leg ${currentVoyage.legsSailed + 1} · Cast Encrypted Fog (Tx 1/3)`)}
                  </span>
                </button>

                {currentVoyage.cargoAtSea > 0 && (
                  <button
                    onClick={handleBankCargo}
                    disabled={busyLabel !== null}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/10 px-5 py-3 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-60"
                  >
                    <Ship className="h-4 w-4" />
                    <span>Return to Port · Bank {currentVoyage.cargoAtSea} Mailbags</span>
                  </button>
                )}
              </div>
            )}

            {/* STAGE 1: Sealed 1-Bit Clue -> Prompt User Decryption */}
            {activePhase === "clue_sealed" && activeReceipt && (
              <div className="space-y-4">
                <div className="rounded-xl border border-sky-500/35 bg-sky-950/25 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-sky-200">
                    <Lock className="h-4 w-4 text-[#38bdf8]" />
                    <span>Fog Drawn On-Chain · 1-Bit Sonar Clue Ready</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#b2c9dc]">
                    The secret fogged dock (
                    <code className="font-mono-code text-sky-200">
                      {shortHex(activeReceipt.fogHandle, 8, 6)}
                    </code>
                    ) is locked inside contract-only ACL — nobody, not even you, can read it.
                    Only your wallet has{" "}
                    <code className="font-mono-code text-sky-200">FHE.allow</code> permission for
                    the 1-bit sonar echo.
                  </p>
                </div>

                <button
                  onClick={handleDecryptClue}
                  disabled={busyLabel !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#38bdf8] px-5 py-3.5 text-sm font-semibold text-[#061826] shadow-[0_10px_28px_rgba(56,189,248,0.28)] transition hover:bg-[#67cdfa] disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>
                    {busyLabel ?? "Sign & Decrypt 1-Bit Sonar Clue (EIP-712 · 0 Gas)"}
                  </span>
                </button>
                <button
                  onClick={handleAbandonLeg}
                  disabled={busyLabel !== null}
                  className="w-full text-center text-[11px] text-[#8aa5bc] underline decoration-dotted underline-offset-2 hover:text-rose-200 disabled:opacity-50"
                >
                  Clue stuck? Abandon this leg (sinks your {currentVoyage.cargoAtSea}-bag hold)
                </button>
              </div>
            )}

            {/* STAGE 2: Planning Route — Safe vs Gamble Strategy (or blind run) */}
            {activePhase === "planning" && (clueStrategy || (activeReceipt && isBlindAxis(activeReceipt.sonarAxis))) && (
              <div className="space-y-4">
                {!clueStrategy && (
                  <div className="rounded-xl border border-rose-400/35 bg-[#25141c] p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-rose-100">
                      <EyeOff className="h-4 w-4 text-rose-300" />
                      <span>Blind Leg · Fog Sealed, No Clue</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#e2c9cf]">
                      The fog dock is encrypted on-chain and nobody can read it, not you and not the
                      house. Pick any 2 docks. Clear run pays{" "}
                      <strong className="text-white">2x mailbags</strong>; one fogged dock sinks your{" "}
                      <strong className="text-white">{currentVoyage.cargoAtSea}-bag hold</strong>.
                    </p>
                  </div>
                )}
                {clueStrategy && (
                <div className="rounded-xl border border-sky-400/35 bg-[#0e2538] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-code text-xs uppercase tracking-wider text-[#7dd3fc]">
                      PRIVATE 1-BIT SONAR ECHO DECRYPTED
                    </span>
                    <span className="rounded-md bg-slate-400/15 px-2 py-0.5 font-mono-code text-[11px] font-semibold text-slate-200">
                      FOG IN {clueStrategy.foggedLabel}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#bdd2e3]">
                    Click any <strong className="text-white">2 docks on the harbor chart</strong>{" "}
                    above, or choose a tactical preset below:
                  </p>

                  {/* 1-Click Safe vs Gamble Quick-Pick Cards */}
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    <button
                      onClick={() => setSelectedDocks([...clueStrategy.safePair])}
                      className="rounded-lg border border-teal-400/40 bg-teal-950/35 p-3 text-left transition hover:border-teal-300"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-teal-200">
                        <span>Safe Channel (100%)</span>
                        <span className="font-mono-code">+{clueStrategy.safeScore} guaranteed</span>
                      </div>
                      <div className="mt-1 font-mono-code text-[11px] text-teal-200/80">
                        {DOCKS[clueStrategy.safePair[0]].code} +{" "}
                        {DOCKS[clueStrategy.safePair[1]].code} · Zero fog risk
                      </div>
                    </button>

                    <button
                      onClick={() => setSelectedDocks([...clueStrategy.bestGamblePair])}
                      className="rounded-lg border border-[#d9a441]/50 bg-[#2a2112]/70 p-3 text-left transition hover:border-[#f2c96b]"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#f7d887]">
                        <span>Fog Gamble (50%)</span>
                        <span className="font-mono-code">
                          +{clueStrategy.bestGambleReward} or sink {currentVoyage.cargoAtSea}
                        </span>
                      </div>
                      <div className="mt-1 font-mono-code text-[11px] text-[#e7ca88]/85">
                        {DOCKS[clueStrategy.bestGamblePair[0]].code} +{" "}
                        {DOCKS[clueStrategy.bestGamblePair[1]].code} · Risk turnback for top haul
                      </div>
                    </button>
                  </div>
                </div>
                )}

                {/* Live Selection Assessment */}
                {routeEval && selectedDocks.length === 2 ? (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                      routeEval.kind === "SAFE"
                        ? "border-teal-500/40 bg-teal-950/30 text-teal-200"
                        : routeEval.kind === "GAMBLE" || routeEval.kind === "BLIND"
                        ? "border-amber-500/40 bg-amber-950/30 text-amber-200"
                        : "border-rose-500/45 bg-rose-950/40 text-rose-200"
                    }`}
                  >
                    <span className="font-semibold">
                      Route: {DOCKS[selectedDocks[0]].code} → {DOCKS[selectedDocks[1]].code} (
                      {routeEval.kind})
                    </span>
                    <span className="font-mono-code text-[11px]">{routeEval.summary}</span>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#274660] px-3.5 py-2.5 text-center text-xs text-[#8aa5bc]">
                    Select {2 - selectedDocks.length} more dock
                    {2 - selectedDocks.length === 1 ? "" : "s"} on the chart to lock your course.
                  </div>
                )}

                <button
                  onClick={handleCommitRoute}
                  disabled={selectedDocks.length !== 2 || busyLabel !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#d9a441] px-5 py-3.5 text-sm font-semibold text-[#08131d] shadow-[0_10px_28px_rgba(217,164,65,0.25)] transition hover:bg-[#e8b959] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Anchor className="h-4 w-4" />
                  <span>
                    {busyLabel ?? "Lock 2-Dock Route On-Chain & Unlock Fog Reveal (Tx 2/3)"}
                  </span>
                </button>
              </div>
            )}

            {/* STAGE 3: Route Locked -> Request KMS Public Decryption & Verify On-Chain */}
            {activePhase === "committed" && activeReceipt && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#d9a441]/40 bg-[#1e261f]/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#f7d887]">
                    <ShieldCheck className="h-4 w-4 text-[#d9a441]" />
                    <span>
                      Route Locked:{" "}
                      {activeReceipt.dockA !== null && activeReceipt.dockB !== null
                        ? `${DOCKS[activeReceipt.dockA].code} + ${DOCKS[activeReceipt.dockB].code}`
                        : "—"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#c6d6e3]">
                    Your course is permanently committed on-chain and{" "}
                    <code className="font-mono-code text-[#f2c96b]">
                      FHE.makePubliclyDecryptable(fogDock)
                    </code>{" "}
                    has been called. Next, fetch the KMS public decryption proof and verify it
                    with{" "}
                    <code className="font-mono-code text-emerald-300">FHE.checkSignatures()</code>.
                  </p>
                </div>

                <button
                  onClick={handleRevealAndScore}
                  disabled={busyLabel !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3.5 text-sm font-semibold text-[#051a14] shadow-[0_10px_28px_rgba(52,211,153,0.28)] transition hover:bg-emerald-300 disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {busyLabel ?? "Verify KMS Proof & Reveal Harbor Fog (Tx 3/3)"}
                  </span>
                </button>
              </div>
            )}

            {/* STAGE 4: Revealed Outcome */}
            {activePhase === "revealed" && activeReceipt && (
              <div className="space-y-4">
                <div
                  className={`rounded-xl border p-4 ${
                    activeReceipt.hitFog
                      ? "border-rose-500/45 bg-rose-950/35"
                      : "border-emerald-500/45 bg-emerald-950/35"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-xl font-semibold text-white">
                      {activeReceipt.hitFog
                        ? "Fog! Turnback, and the Hold Sinks"
                        : `Delivered · +${activeReceipt.score} Mailbags${
                            isBlindAxis(activeReceipt.sonarAxis) ? " (Blind 2x)" : ""
                          }`}
                    </h3>
                    <span className="rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 font-mono-code text-[11px] text-[#e2edf6]">
                      FOG WAS AT{" "}
                      {activeReceipt.revealedFogDock !== null
                        ? DOCKS[activeReceipt.revealedFogDock].code
                        : "?"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#d2e0ec]">
                    {activeReceipt.hitFog
                      ? `Dense sea fog closed ${
                          activeReceipt.revealedFogDock !== null
                            ? `${DOCKS[activeReceipt.revealedFogDock].code} (${
                                DOCKS[activeReceipt.revealedFogDock].name
                              })`
                            : "your target dock"
                        }. The mailboat had to return to port empty-handed. Check the Receipt Explorer to audit the KMS proof.`
                      : `Your route avoided the fogged dock and delivered ${activeReceipt.score} mailbags. KMS signature verification and deterministic score audit both passed.`}
                  </p>
                </div>

                {lastVoyageEvent && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-sm ${
                      lastVoyageEvent.kind === "sunk"
                        ? "border-rose-500/45 bg-rose-950/40 text-rose-100"
                        : lastVoyageEvent.kind === "banked"
                        ? "border-emerald-500/45 bg-emerald-950/35 text-emerald-100"
                        : "border-[#d9a441]/40 bg-[#2a2112]/60 text-[#f7d887]"
                    }`}
                  >
                    {lastVoyageEvent.kind === "sunk" &&
                      (lastVoyageEvent.lost > 0
                        ? `The hold went down with the boat: ${lastVoyageEvent.lost} unbanked mailbags lost. A new voyage starts with ${SONAR_CHARGES} fresh pings.`
                        : `Fog on an empty hold: nothing lost but the leg. A new voyage starts with ${SONAR_CHARGES} fresh pings.`)}
                    {lastVoyageEvent.kind === "banked" &&
                      `Final leg done. Voyage auto-banked: +${lastVoyageEvent.banked} mailbags to your score.`}
                    {lastVoyageEvent.kind === "continue" &&
                      `Hold at sea: ${lastVoyageEvent.voyage.cargoAtSea} mailbags · ${
                        SONAR_CHARGES - lastVoyageEvent.voyage.pingsUsed
                      } pings left · leg ${lastVoyageEvent.voyage.legsSailed + 1} of ${VOYAGE_LEGS} next. Push on, or bank it?`}
                  </div>
                )}

                <div className={`grid gap-2.5 ${currentVoyage.cargoAtSea > 0 ? "sm:grid-cols-2" : ""}`}>
                  <button
                    onClick={handlePrepareNextRound}
                    disabled={busyLabel !== null}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#d9a441] px-5 py-3.5 text-sm font-semibold text-[#08131d] transition hover:bg-[#e8b959] disabled:opacity-60"
                  >
                    <Compass className="h-4 w-4" />
                    <span>
                      {currentVoyage.cargoAtSea > 0
                        ? `Push On to Leg ${currentVoyage.legsSailed + 1}`
                        : "Set Sail on a New Voyage"}
                    </span>
                  </button>
                  {currentVoyage.cargoAtSea > 0 && (
                    <button
                      onClick={handleBankCargo}
                      disabled={busyLabel !== null}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-5 py-3.5 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/25 disabled:opacity-60"
                    >
                      <Ship className="h-4 w-4" />
                      <span>{busyLabel ?? `Return to Port · Bank ${currentVoyage.cargoAtSea}`}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN (5 cols): Captain KPI Strip + Receipt Explorer / Log / Leaderboard */}
        <aside className="space-y-4 lg:col-span-5">
          {/* Captain Voyage KPI Strip */}
          <div className="grid grid-cols-4 gap-2.5 rounded-2xl border border-[#223d55] bg-[#0c1c2b]/95 p-3.5">
            <div className="rounded-xl bg-[#091521] p-2.5 text-center">
              <div className="text-[10px] uppercase tracking-wider text-[#7c99b2]">Banked</div>
              <div className="font-display mt-0.5 text-2xl font-bold text-[#f2c96b]">
                {currentStats.totalScore}
              </div>
            </div>
            <div className="rounded-xl bg-[#091521] p-2.5 text-center">
              <div className="text-[10px] uppercase tracking-wider text-[#7c99b2]">At Sea</div>
              <div className="font-display mt-0.5 text-2xl font-bold text-[#f3ede2]">
                {currentVoyage.cargoAtSea}
              </div>
            </div>
            <div className="rounded-xl bg-[#091521] p-2.5 text-center">
              <div className="text-[10px] uppercase tracking-wider text-[#7c99b2]">Pings</div>
              <div className="font-display mt-1 text-xl font-bold tracking-wider text-[#7dd3fc]">
                {"●".repeat(Math.max(pingsLeft, 0))}
                <span className="text-[#2a4a66]">{"●".repeat(SONAR_CHARGES - Math.max(pingsLeft, 0))}</span>
              </div>
            </div>
            <div className="rounded-xl bg-[#091521] p-2.5 text-center">
              <div className="text-[10px] uppercase tracking-wider text-[#7c99b2]">Leg</div>
              <div className="font-display mt-0.5 flex items-center justify-center gap-1 text-2xl font-bold text-[#f3ede2]">
                <Flame className="h-4 w-4 text-amber-400" />
                {Math.min(currentVoyage.legsSailed + (activeReceipt?.phase === "revealed" ? 0 : 1), VOYAGE_LEGS)}/{VOYAGE_LEGS}
              </div>
            </div>
          </div>

          {/* Tabbed Inspector Panel */}
          <div className="rounded-2xl border border-[#223d55] bg-[#0c1c2b]/95 p-4 shadow-lg">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#1c3449] pb-3">
              <div className="flex gap-1.5">
                {[
                  { id: "receipt" as RightTab, label: "Receipt & Audit" },
                  { id: "log" as RightTab, label: `Voyage Log (${voyageHistory.length})` },
                  { id: "leaderboard" as RightTab, label: "Leaderboard" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setRightTab(tab.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      rightTab === tab.id
                        ? "bg-[#1a3349] text-[#f5efe6] border border-[#2f5475]"
                        : "text-[#86a3bc] hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {mode === "preview" && voyageHistory.length > 0 && (
                <button
                  onClick={handleResetPreview}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[#7e9bb4] hover:bg-[#14283a] hover:text-white"
                  title="Reset Simulation Preview voyage"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {rightTab === "receipt" && <ReceiptExplorer receipt={inspectedReceipt} />}

            {rightTab === "log" && (
              <div className="space-y-2.5">
                {voyageHistory.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#213b52] p-5 text-center text-xs text-[#89a5bc]">
                    Complete a round to record your verifiable voyage log entries here.
                  </div>
                ) : (
                  voyageHistory.map((item) => (
                    <button
                      key={item.roundId}
                      onClick={() => {
                        setSelectedReceiptId(item.roundId);
                        setRightTab("receipt");
                      }}
                      className="flex w-full items-center justify-between rounded-xl border border-[#1f3950] bg-[#0a1724] px-3.5 py-3 text-left transition hover:border-[#d9a441]/60"
                    >
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#f5efe6]">
                          <span>Round #{item.roundId}</span>
                          <span className="rounded bg-[#13293c] px-1.5 py-0.5 font-mono-code text-[10px] text-[#8db2cf]">
                            {item.routeKind ?? "ROUTE"}
                          </span>
                        </div>
                        <div className="mt-1 font-mono-code text-[11px] text-[#8ca8c0]">
                          Route:{" "}
                          {item.dockA !== null && item.dockB !== null
                            ? `${DOCKS[item.dockA].code}+${DOCKS[item.dockB].code}`
                            : "—"}{" "}
                          · Fog:{" "}
                          {item.revealedFogDock !== null
                            ? DOCKS[item.revealedFogDock].code
                            : "?"}
                        </div>
                      </div>
                      <div
                        className={`font-display text-lg font-bold ${
                          item.hitFog ? "text-rose-400" : "text-emerald-300"
                        }`}
                      >
                        {item.hitFog ? "0" : `+${item.score}`}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}

            {rightTab === "leaderboard" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#8ca8c0]">
                  <span className="flex items-center gap-1.5 font-medium text-[#f3ede2]">
                    <Trophy className="h-4 w-4 text-[#d9a441]" />
                    Harbor Voyage Standings
                  </span>
                  <span className="font-mono-code text-[10px]">
                    {mode === "sepolia" ? "ON-CHAIN SEPOLIA" : "PREVIEW BENCHMARKS"}
                  </span>
                </div>

                {leaderboardRows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#213b52] p-5 text-center text-xs text-[#89a5bc]">
                    Connect &amp; sync your deployed Sepolia contract to load on-chain standings.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {leaderboardRows.map((row, idx) => (
                      <div
                        key={row.player}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                          row.isCurrentPlayer
                            ? "border-[#d9a441]/60 bg-[#1e2a36]"
                            : "border-[#1d354a] bg-[#091622]"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#13283b] font-mono-code text-xs font-bold text-[#f2c96b]">
                            {idx + 1}
                          </span>
                          <div>
                            <div className="text-xs font-semibold text-[#f5efe6]">
                              {row.label ?? shortHex(row.player, 8, 6)}
                            </div>
                            <div className="font-mono-code text-[10.5px] text-[#84a1b9]">
                              {row.roundsCompleted} rounds · {row.successfulDeliveries} delivered ·
                              best {row.bestRoundScore}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-display text-lg font-bold text-[#f2c96b]">
                            {row.totalScore}
                          </div>
                          <div className="font-mono-code text-[9.5px] text-[#7c98b0]">bags</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Official Mandatory Disclaimer Footer (Always Visible) */}
      <footer className="mt-auto border-t border-[#1c3449] bg-[#061019]/95 px-4 py-4">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
          <p className="text-xs font-medium text-[#c5d6e4]">
            <span className="font-mono-code text-[11px] uppercase tracking-wider text-[#d9a441]">
              Disclaimer:{" "}
            </span>
            {OFFICIAL_DISCLAIMER}
          </p>
          <p className="font-mono-code text-[11px] text-[#6f8ca4]">
            Fog Mailboat · FHEVM Confidential Gaming · Sepolia Testnet
          </p>
        </div>
      </footer>

      <HowFheWorksModal open={showHowItWorks} onClose={() => setShowHowItWorks(false)} />
    </div>
  );
}

export default App;
