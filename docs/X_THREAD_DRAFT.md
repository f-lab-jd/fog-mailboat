# Fog Mailboat — X Thread Draft (Season 5 Confidential Gaming)

> **Pre-Publish Checklist (DO NOT POST UNTIL SEPOLIA DEPLOY + DEMO URL + VIDEO ARE LIVE)**
> - Keep the public GitHub repo name and live demo domain strictly as **`fog-mailboat`** (never include `"zama"` in project title, repo name, or domain).
> - Replace `[DEMO_URL]`, `[REPO_URL]`, `[SEPOLIA_ADDR]`, `[TX_URL]`, and update the measured Sepolia gas figure after live deploy.
> - Attach JD's real-person **≤ 3 min video pitch** to Tweet 1 (posting on X is preferred by the submission form).
> - Every tweet below is strictly **≤ 270 characters** (verified).

---

## Tweet 1 (Hook + Real-Person Pitch Video)

Meet Fog Mailboat — a hidden-information maritime game for #ZamaDeveloperProgram Season 5 (@zama).

4 docks show mailbags (5, 1, 1, 2). 1 dock is secretly closed by on-chain fog.

On a public chain, storage leaks it. With FHEVM, the risk is real. ⛵🌫️

[ATTACH JD's REAL-HUMAN PITCH VIDEO HERE]

---

## Tweet 2 (The 1-Bit Sonar Dilemma)

How a round plays:

1) Pick N/S or E/W sonar
2) `FHE.randEuint8(4)` draws secret fog on-chain
3) Decrypt ONLY a 1-bit clue via EIP-712 ("Fog in NORTH")
4) Take Safe (3 guaranteed) or Gamble across fog (7 or 0 turnback)

Even the player can't peek before sailing.

---

## Tweet 3 (Strict FHEVM Flow & KMS Audit)

3 txs, 1 private decrypt signature:

• `startRound(axis)`: contract-only `fogDock`, player-only 1-bit `FHE.allow`
• `commitRoute(roundId, dockA, dockB)`: locks route & unlocks public decrypt
• `revealAndScore(roundId, clearFogDock, proof)`: `FHE.checkSignatures`

[ATTACH SCREENSHOT: docs/screenshots/03-kms-reveal-and-audit.png]

---

## Tweet 4 (Honest FHEVM UX Telemetry)

Every round includes a live Verifiable Receipt Explorer:

• Original `euint8` fog & `ebool` clue handles + ACL trace
• Deterministic score audit vs on-chain events
• Gas & latency (Hardhat FHEVM benchmarks: ~650k gas / 3 txs; update w/ live Sepolia gas)

[ATTACH SCREENSHOT: docs/screenshots/02-clue-and-route-planning.png]

---

## Tweet 5 (Links + Mandatory Disclaimer)

Try Fog Mailboat (Preview or Sepolia Live):
🌐 [DEMO_URL]
💻 [REPO_URL]
📜 [SEPOLIA_ADDR]
🧾 [TX_URL]

@zama #ZamaDeveloperProgram

Disclaimer: This project is not audited, endorsed or operated by Zama. Use at your own risk.
