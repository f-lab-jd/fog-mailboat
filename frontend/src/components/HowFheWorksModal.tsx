import React from "react";
import { EyeOff, ShieldCheck, X } from "lucide-react";

interface HowFheWorksModalProps {
  open: boolean;
  onClose: () => void;
}

export const HowFheWorksModal: React.FC<HowFheWorksModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fhe-modal-title"
    >
      <div className="relative w-full max-w-2xl rounded-2xl border border-[#2b4863] bg-[#0b1926] p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#8ba6bd] hover:bg-[#162d42] hover:text-white"
          aria-label="Close modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2.5 text-[#38bdf8]">
          <EyeOff className="h-5 w-5" />
          <span className="font-mono-code text-xs uppercase tracking-widest">
            Why Confidentiality Makes The Game Possible
          </span>
        </div>

        <h2 id="fhe-modal-title" className="font-display mt-2 text-2xl font-semibold text-[#f5efe6]">
          Impossible on a Transparent Blockchain
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-rose-300">
              Transparent Chain (Broken)
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#cbd5e1]">
              On standard EVM chains, storage slots and transaction traces are public. Anyone
              inspecting the RPC reads which dock is fogged before departing and picks the top 2
              clear docks every single round with zero risk.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              FHEVM Protocol (Fog Mailboat)
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#cbd5e1]">
              The closed dock is generated as an encrypted{" "}
              <code className="font-mono-code text-xs text-emerald-200">euint8</code> via{" "}
              <code className="font-mono-code text-xs text-emerald-200">FHE.randEuint8(4)</code>.
              Only a 1-bit homomorphic sonar clue is authorized to the player via{" "}
              <code className="font-mono-code text-xs text-emerald-200">FHE.allow</code> — keeping
              the 50/50 risk/reward dilemma genuinely real.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-2.5 rounded-xl border border-[#1f3950] bg-[#09141f] p-4 text-xs text-[#b5cadb]">
          <div className="flex items-center gap-2 font-semibold text-[#f3ede2]">
            <ShieldCheck className="h-4 w-4 text-[#d9a441]" />
            <span>Exact 3-Transaction + 1-Signature Cryptographic Lifecycle</span>
          </div>
          <ol className="list-decimal space-y-1.5 pl-4 leading-relaxed">
            <li>
              <strong className="text-[#f3ede2]">Tx 1 · startRound(axis):</strong> Draws encrypted{" "}
              <code className="font-mono-code text-[#7dd3fc]">fogDock</code> (contract-only ACL) and
              computes 1-bit encrypted{" "}
              <code className="font-mono-code text-[#7dd3fc]">sonarClue</code> (player-only ACL).
            </li>
            <li>
              <strong className="text-[#f3ede2]">Off-chain · EIP-712 User Decrypt (0 gas):</strong>{" "}
              Player signs once to privately decrypt their 1-bit clue via Relayer KMS. Neither
              RPC observers nor other players can read it.
            </li>
            <li>
              <strong className="text-[#f3ede2]">Tx 2 · commitRoute(roundId, dockA, dockB):</strong> Locks 2 docks
              immutably on-chain and calls{" "}
              <code className="font-mono-code text-[#f2c96b]">
                FHE.makePubliclyDecryptable(fogDock)
              </code>
              .
            </li>
            <li>
              <strong className="text-[#f3ede2]">Tx 3 · revealAndScore(roundId, clearFogDock, proof):</strong>{" "}
              Verifies KMS signatures via{" "}
              <code className="font-mono-code text-emerald-300">FHE.checkSignatures</code> against
              the original ciphertext handle and records the deterministic score.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
};
