import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Fuel,
  KeyRound,
  Lock,
  ShieldCheck,
  Timer,
} from "lucide-react";
import {
  DOCKS,
  SEPOLIA_EXPLORER_URL,
  computeDeterministicScore,
  shortHex,
  type RoundReceiptRecord,
} from "../lib/game";

interface ReceiptExplorerProps {
  receipt: RoundReceiptRecord | null;
}

export const ReceiptExplorer: React.FC<ReceiptExplorerProps> = ({ receipt }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (label: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  if (!receipt) {
    return (
      <div className="rounded-xl border border-[#1f364b] bg-[#0c1b29]/80 p-5 text-sm text-[#9bb3c8]">
        <div className="mb-2 flex items-center gap-2 font-medium text-[#f3ede2]">
          <ShieldCheck className="h-4 w-4 text-[#38bdf8]" />
          <span>Verifiable Round Receipt Explorer</span>
        </div>
        <p className="leading-relaxed">
          Start a round to inspect the encrypted{" "}
          <code className="font-mono-code text-xs text-[#7dd3fc]">euint8</code> fog handle,
          player-exclusive 1-bit{" "}
          <code className="font-mono-code text-xs text-[#7dd3fc]">ebool</code> sonar clue ACL,
          route commitment, KMS signature verification, and deterministic score audit.
        </p>
      </div>
    );
  }

  const totalGas =
    (receipt.startStep.gasUsed ?? 0) +
    (receipt.commitStep?.gasUsed ?? 0) +
    (receipt.revealStep?.gasUsed ?? 0);

  const totalLatencyMs =
    receipt.startStep.latencyMs +
    (receipt.clueStep?.latencyMs ?? 0) +
    (receipt.commitStep?.latencyMs ?? 0) +
    (receipt.publicDecryptLatencyMs ?? 0) +
    (receipt.revealStep?.latencyMs ?? 0);

  const txCount =
    1 + (receipt.commitStep ? 1 : 0) + (receipt.revealStep ? 1 : 0);

  const deterministicCheck =
    receipt.phase === "revealed" &&
    receipt.dockA !== null &&
    receipt.dockB !== null &&
    receipt.revealedFogDock !== null
      ? computeDeterministicScore(
          receipt.mailbags,
          receipt.dockA,
          receipt.dockB,
          receipt.revealedFogDock,
          receipt.sonarAxis === 2
        )
      : null;
  const blindLeg = receipt.sonarAxis === 2;

  const auditMatches =
    deterministicCheck !== null &&
    receipt.score !== null &&
    receipt.hitFog !== null &&
    deterministicCheck.score === receipt.score &&
    deterministicCheck.hitFog === receipt.hitFog;

  const isSepolia = receipt.mode === "sepolia";

  return (
    <div className="space-y-3.5">
      {/* UX Telemetry Summary (Addresses real FHEVM UX transparency) */}
      <div className="rounded-xl border border-[#223d55] bg-[#0c1d2d] p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="font-mono-code text-[11px] uppercase tracking-wider text-[#8fb2cc]">
            FHEVM UX Telemetry · Round #{receipt.roundId}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono-code text-[10px] font-medium ${
              isSepolia
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
            }`}
          >
            {isSepolia ? "SEPOLIA LIVE" : "SIMULATION PREVIEW"}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-[#1a3145] bg-[#091521] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] text-[#7e9bb4]">
              <Fuel className="h-3 w-3 text-[#d9a441]" />
              <span>Total Gas</span>
            </div>
            <div className="mt-0.5 font-mono-code text-xs font-semibold text-[#f3ede2]">
              {totalGas.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#6d88a0]">{txCount}/3 txs</div>
          </div>

          <div className="rounded-lg border border-[#1a3145] bg-[#091521] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] text-[#7e9bb4]">
              <KeyRound className="h-3 w-3 text-[#38bdf8]" />
              <span>Decrypt Sigs</span>
            </div>
            <div className="mt-0.5 font-mono-code text-xs font-semibold text-[#f3ede2]">
              {receipt.clueStep ? "1 EIP-712" : "0 / 1"}
            </div>
            <div className="text-[10px] text-[#6d88a0]">
              {receipt.clueStep ? `${receipt.clueStep.latencyMs} ms` : "pending"}
            </div>
          </div>

          <div className="rounded-lg border border-[#1a3145] bg-[#091521] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] text-[#7e9bb4]">
              <Timer className="h-3 w-3 text-[#2dd4bf]" />
              <span>Wait Time</span>
            </div>
            <div className="mt-0.5 font-mono-code text-xs font-semibold text-[#f3ede2]">
              {(totalLatencyMs / 1000).toFixed(2)}s
            </div>
            <div className="text-[10px] text-[#6d88a0]">
              {receipt.publicDecryptLatencyMs !== null
                ? `KMS ${receipt.publicDecryptLatencyMs}ms`
                : "in progress"}
            </div>
          </div>
        </div>
      </div>

      {/* Step-by-step Cryptographic Audit Trail */}
      <div className="space-y-2.5">
        {/* Step 1: startRound */}
        <div className="rounded-xl border border-[#1e364a] bg-[#0b1926] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#f3ede2]">
              1. On-Chain Fog Draw ·{" "}
              <code className="font-mono-code text-[#7dd3fc]">startRound()</code>
            </span>
            <span className="font-mono-code text-[11px] text-[#8ba6bd]">
              {receipt.startStep.gasUsed !== null
                ? `${receipt.startStep.gasUsed.toLocaleString()} gas · ${receipt.startStep.latencyMs}ms`
                : "on-chain (resumed)"}
            </span>
          </div>
          <div className="mt-2 space-y-1.5 font-mono-code text-[11px]">
            <div className="flex items-center justify-between gap-2 text-[#9eb7cd]">
              <span className="text-[#6f8ba3]">fogHandle (euint8)</span>
              <button
                onClick={() => handleCopy("fog", receipt.fogHandle)}
                className="flex items-center gap-1 text-[#cbd5e1] hover:text-[#f2c96b]"
                title={receipt.fogHandle}
              >
                <span>{shortHex(receipt.fogHandle, 10, 6)}</span>
                <Copy className="h-3 w-3" />
                {copiedKey === "fog" && <span className="text-emerald-400">copied</span>}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-[#9eb7cd]">
              <span className="text-[#6f8ba3]">clueHandle (ebool)</span>
              <button
                onClick={() => handleCopy("clue", receipt.clueHandle)}
                className="flex items-center gap-1 text-[#7dd3fc] hover:text-[#f2c96b]"
                title={receipt.clueHandle}
              >
                <span>{blindLeg ? "none (blind leg)" : shortHex(receipt.clueHandle, 10, 6)}</span>
                <Copy className="h-3 w-3" />
                {copiedKey === "clue" && <span className="text-emerald-400">copied</span>}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 text-[10px]">
              <span className="inline-flex items-center gap-1 rounded bg-[#122638] px-1.5 py-0.5 text-[#93c5fd]">
                <Lock className="h-2.5 w-2.5" />
                {blindLeg ? "ACL: fog=contract-only · no clue issued" : "ACL: fog=contract-only · clue=player-only"}
              </span>
              {receipt.startStep.txHash &&
                (isSepolia ? (
                  <a
                    href={`${SEPOLIA_EXPLORER_URL}/tx/${receipt.startStep.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#d9a441] hover:underline"
                  >
                    tx <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                ) : (
                  <span className="text-[#6c869c]">
                    sim {shortHex(receipt.startStep.txHash, 6, 4)}
                  </span>
                ))}
            </div>
          </div>
        </div>

        {/* Step 2: EIP-712 Private Clue Decryption */}
        <div
          className={`rounded-xl border p-3 ${
            receipt.clueStep
              ? "border-[#1e364a] bg-[#0b1926]"
              : "border-dashed border-[#1e364a]/60 bg-[#091521]/50 opacity-70"
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#f3ede2]">
              2. Private User Decrypt ·{" "}
              <code className="font-mono-code text-[#7dd3fc]">FHE.allow(clue)</code>
            </span>
            <span className="font-mono-code text-[11px] text-[#8ba6bd]">
              {receipt.clueStep
                ? `1 sig · 0 gas · ${receipt.clueStep.latencyMs}ms`
                : blindLeg ? "Skipped · blind leg" : "Awaiting signature"}
            </span>
          </div>
          {receipt.decryptedClue !== null && (
            <div className="mt-1.5 font-mono-code text-[11px] text-[#7dd3fc]">
              1-bit Echo:{" "}
              {receipt.sonarAxis === 0
                ? receipt.decryptedClue
                  ? "true → Fog in NORTH {NW, NE}"
                  : "false → Fog in SOUTH {SW, SE}"
                : receipt.decryptedClue
                ? "true → Fog in WEST {NW, SW}"
                : "false → Fog in EAST {NE, SE}"}
            </div>
          )}
        </div>

        {/* Step 3: Route Commitment */}
        <div
          className={`rounded-xl border p-3 ${
            receipt.commitStep
              ? "border-[#1e364a] bg-[#0b1926]"
              : "border-dashed border-[#1e364a]/60 bg-[#091521]/50 opacity-70"
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#f3ede2]">
              3. Route Lock ·{" "}
              <code className="font-mono-code text-[#f2c96b]">commitRoute()</code>
            </span>
            <span className="font-mono-code text-[11px] text-[#8ba6bd]">
              {receipt.commitStep
                ? receipt.commitStep.gasUsed !== null
                  ? `${receipt.commitStep.gasUsed.toLocaleString()} gas · ${receipt.commitStep.latencyMs}ms`
                  : "on-chain (resumed)"
                : "Pending"}
            </span>
          </div>
          {receipt.dockA !== null && receipt.dockB !== null && (
            <div className="mt-1.5 flex items-center justify-between font-mono-code text-[11px] text-[#e2d4b7]">
              <span>
                Locked: {DOCKS[receipt.dockA].code} + {DOCKS[receipt.dockB].code}{" "}
                {receipt.routeKind ? `(${receipt.routeKind})` : ""}
              </span>
              {receipt.commitStep?.txHash &&
                (isSepolia ? (
                  <a
                    href={`${SEPOLIA_EXPLORER_URL}/tx/${receipt.commitStep.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#d9a441] hover:underline"
                  >
                    tx <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                ) : (
                  <span className="text-[#6c869c]">
                    sim {shortHex(receipt.commitStep.txHash, 6, 4)}
                  </span>
                ))}
            </div>
          )}
        </div>

        {/* Step 4: KMS Reveal & Deterministic Score Audit */}
        <div
          className={`rounded-xl border p-3 ${
            receipt.revealStep
              ? auditMatches
                ? "border-emerald-500/35 bg-[#0b1f22]"
                : "border-rose-500/45 bg-rose-950/35"
              : "border-dashed border-[#1e364a]/60 bg-[#091521]/50 opacity-70"
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#f3ede2]">
              4. KMS Proof &amp; Audit ·{" "}
              <code className="font-mono-code text-emerald-300">FHE.checkSignatures()</code>
            </span>
            <span className="font-mono-code text-[11px] text-[#8ba6bd]">
              {receipt.revealStep
                ? receipt.revealStep.gasUsed !== null
                  ? `${receipt.revealStep.gasUsed.toLocaleString()} gas · ${receipt.revealStep.latencyMs}ms`
                  : "on-chain (resumed)"
                : "Pending"}
            </span>
          </div>

          {deterministicCheck &&
            receipt.dockA !== null &&
            receipt.dockB !== null &&
            receipt.revealedFogDock !== null && (
              <div className="mt-2 space-y-1.5 font-mono-code text-[11px]">
                <div className="flex items-center justify-between text-[#a9c4d8]">
                  <span>Revealed Fog Dock</span>
                  <span className="font-semibold text-[#fda4af]">
                    {DOCKS[receipt.revealedFogDock].code} (index {receipt.revealedFogDock})
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#a9c4d8]">
                  <span>KMS Proof Bundle</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[#94a3b8]">
                      {shortHex(receipt.decryptionProofPreview, 10, 6)}
                    </span>
                    {receipt.revealStep?.txHash &&
                      (isSepolia ? (
                        <a
                          href={`${SEPOLIA_EXPLORER_URL}/tx/${receipt.revealStep.txHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#d9a441] hover:underline"
                        >
                          tx <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : (
                        <span className="text-[#6c869c]">
                          sim {shortHex(receipt.revealStep.txHash, 6, 4)}
                        </span>
                      ))}
                  </div>
                </div>
                {auditMatches ? (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-2.5 py-2 text-[11px] text-emerald-200">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Deterministic Score Audit Passed</span>
                    </div>
                    <div className="mt-1 text-[10px] text-emerald-200/85">
                      {deterministicCheck.hitFog
                        ? `Fog(${DOCKS[receipt.revealedFogDock].code}) ∈ {${DOCKS[receipt.dockA].code}, ${DOCKS[receipt.dockB].code}} ⇒ Turnback = 0 (matches on-chain ${receipt.score})`
                        : `${DOCKS[receipt.dockA].code}(${receipt.mailbags[receipt.dockA]}) + ${DOCKS[receipt.dockB].code}(${receipt.mailbags[receipt.dockB]}) ${blindLeg ? " × 2 (blind)" : ""} = ${deterministicCheck.score} (matches on-chain ${receipt.score})`}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-2.5 py-2 text-[11px] text-rose-200">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                      <span>Deterministic Score Audit Mismatch</span>
                    </div>
                    <div className="mt-1 text-[10px] text-rose-200/85">
                      Recomputed {deterministicCheck.score} (hitFog={String(deterministicCheck.hitFog)})
                      != recorded {String(receipt.score)} (hitFog={String(receipt.hitFog)})
                    </div>
                  </div>
                )}
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
