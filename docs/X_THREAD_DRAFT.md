# Fog Mailboat — X Thread Draft (Season 5 Confidential Gaming)

> **Do not post until:** Sepolia deploy is live, the demo URL points at it, and JD's real-voice video is ready.
> Replace `[DEMO_URL]`, `[REPO_URL]`, `[SEPOLIA_ADDR]`, `[TX_URL]` before posting. Every post below is ≤ 270 characters (checked with `scripts/check-thread-length.mjs`).
> Never put "zama" in the project name, repo name, or domain. Tagging @zama and the hashtag is fine.

---

## Post 1 (hook + video)

Fog Mailboat: a push-your-luck boat game for #ZamaDeveloperProgram Season 5 @zama

One dock is hidden in fog. Sail into it and your whole hold sinks.

Nobody knows where the fog is. Not you, not the house, not the chain. ⛵🌫️

[ATTACH JD'S REAL-VOICE VIDEO]

---

## Post 2 (how it plays)

A voyage = 5 legs.

Each leg: pick 2 docks, collect their mail.
Before sailing, ping sonar: 1 encrypted bit tells you which half holds the fog.
Only 3 pings per voyage. Or sail blind for 2x.

Push on, or return to port and bank it?

---

## Post 3 (why FHE)

Public chain: the fog sits in storage. Anyone reads it and never sinks.

FHEVM: fog = FHE.randEuint8(4), drawn in your own tx, readable by no one. No oracle, no trusted house. Your 1-bit clue is FHE.allow'd to you alone. Fog opens only after you lock a route.

---

## Post 4 (verifiable)

Every leg is checkable:

• reveal verified on-chain with FHE.checkSignatures
• Receipt panel links every Sepolia tx
• anyone can recompute the score from events
• 12 contract tests: randomness, ACL, forged proofs, voyage rules

[ATTACH: docs/screenshots/03-kms-reveal-and-audit.png]

---

## Post 5 (links + disclaimer)

Play (no wallet needed for Preview, Sepolia for live):
🌐 [DEMO_URL]
💻 [REPO_URL]
📜 [SEPOLIA_ADDR]
🧾 [TX_URL]

This project is not audited, endorsed or operated by Zama. Use at your own risk.
