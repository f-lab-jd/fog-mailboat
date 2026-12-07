# Fog Mailboat — X Thread Draft (Season 5 Confidential Gaming)

> **Pre-Publish Checklist (DO NOT POST UNTIL SEPOLIA DEPLOY + DEMO URL + VIDEO ARE LIVE)**
> - Replace `[LIVE_DEMO_URL]`, `[GITHUB_REPO_URL]`, `[SEPOLIA_CONTRACT_ADDRESS]`, and `[SEPOLIA_TX_LINK]`.
> - Attach JD's real-person **2m 50s video pitch** to Tweet 1 (posting the video on X is preferred by the official submission form).
> - Verify `@zama` tag and `#ZamaDeveloperProgram` hashtag are present.
> - Verify the project title is **Fog Mailboat** (never include "Zama" in the project name).

---

## Tweet 1 (Hook + 2m 50s Human Pitch Video)

Meet **Fog Mailboat** — a confidential harbor delivery game built for #ZamaDeveloperProgram Season 5 (@zama).

4 docks show their mailbags (NW=5, NE=1, SW=1, SE=2).
1 dock is secretly closed by on-chain fog.

On a transparent chain, you'd just inspect storage and pick the best 2 clear docks every round.
With encrypted state, the tension is actually real. ⛵🌫️

Watch the 2m50s live playthrough below 👇

[ATTACH JD's 2m50s HUMAN PITCH VIDEO HERE]

---

## Tweet 2 (The 1-Bit Sonar Dilemma)

How a round works:

1️⃣ Pick a sonar sweep axis (North/South or East/West)
2️⃣ On-chain `FHE.randEuint8(4)` draws the secret fog dock
3️⃣ Decrypt ONLY a **1-bit encrypted sonar clue** via EIP-712 (e.g., *"Fog is in the North half"*)
4️⃣ Choose:
• Safe channel (`SW + SE` = **3 guaranteed**)
• Fog gamble (`NW + SE` = **7 mailbags** or **0 turnback**)

Even the player cannot decrypt which dock is fogged until after locking their route.

---

## Tweet 3 (Strict FHEVM Cryptography & Deterministic Audit)

Zero trust, 3 transactions, 1 private decrypt signature:

• `startRound(axis)` → `FHE.randEuint8(4)` + homomorphic 1-bit clue. ACL: `fogDock` is contract-only; `sonarClue` is `FHE.allow(clue, player)`.
• `commitRoute(dockA, dockB)` → locks route immutably, then calls `FHE.makePubliclyDecryptable(fogDock)`.
• `revealAndScore(clearFog, proof)` → verifies KMS proof via `FHE.checkSignatures` against the original handle & scores deterministically.

Tamper with the cleartext or proof? Instant revert.

[ATTACH SCREENSHOT: docs/screenshots/03-kms-reveal-and-audit.png]

---

## Tweet 4 (Honest FHEVM UX Telemetry)

We built a live **Verifiable Round Receipt Explorer** right next to the nautical chart:

• Original `euint8` fog handle & `ebool` clue handle
• ACL permission trace
• Live gas used per tx (~650k total gas across 3 txs in FHEVM benchmarks)
• Exact EIP-712 decrypt signature count (1/round) & Relayer latency

Confidential UX shouldn't be a black box — players and judges can audit every byte.

[ATTACH SCREENSHOT: docs/screenshots/02-clue-and-route-planning.png]

---

## Tweet 5 (Try It + Links + Official Disclaimer)

Try **Fog Mailboat** right now — instant Simulation Preview (no wallet needed) or full Sepolia FHEVM Live mode:

🌐 Live Demo: [LIVE_DEMO_URL]
💻 Smart Contract & Frontend Repo: [GITHUB_REPO_URL]
📜 Sepolia Contract: https://sepolia.etherscan.io/address/[SEPOLIA_CONTRACT_ADDRESS]
🧾 Sample Verified Round Tx: [SEPOLIA_TX_LINK]

Built for @zama #ZamaDeveloperProgram Season 5: Confidential Gaming.

Disclaimer: This project is not audited, endorsed or operated by Zama. Use at your own risk.
