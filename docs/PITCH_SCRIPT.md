# Fog Mailboat — 2m 50s Live Pitch Script & Demo Cue Sheet

> **Important Submission Rules (Season 5 Confidential Gaming)**
> - **Real human pitch only**: Record with JD's own voice (and optional webcam PiP). AI-generated video or voice is strictly disqualified.
> - **Hard time limit**: Maximum **3:00** (this script targets **2:50** for a clean 10-second safety margin).
> - **Approved hosting**: Post on **X (preferred)**, **YouTube**, or **Loom**. Other hosts are not considered.
> - **Title hygiene**: Always say and title the project **Fog Mailboat** (never put "Zama" in the project name).
> - **Visible disclaimer**: Keep the footer disclaimer visible on screen during the walkthrough.

---

## Pre-Recording Setup (2 Minutes Before Hit Record)

1. Open the live **Fog Mailboat** web app in Chrome (1440×900 or 1280×800, 100% zoom, clean bookmarks bar hidden).
2. Connect your Sepolia wallet with a fresh address (or Round #1 state so the harbor starts on the iconic **`NW=5, NE=1, SW=1, SE=2`** chart).
3. Keep a second browser tab ready with the deployed **FogMailboat** contract on Sepolia Etherscan (`https://sepolia.etherscan.io/address/<CONTRACT>`).
4. Optional: keep a third tab open on `contracts/FogMailboat.sol` lines 155–270 for a 3-second code flash during the audit section.
5. Do one dry-run check of your mic levels and timer.

---

## Beat-by-Beat Script & Click Cue Sheet (Target: 2:50)

### Segment 1 · Opening Hook — Why FHE Is Essential (`0:00 – 0:20`, 20s)

- **On Screen**: Opening Harbor Chart (`NW=5, NE=1, SW=1, SE=2`), cursor circling the 4 docks.
- **Click**: None yet (stay on the clean opening chart).
- **Spoken Script**:
  > "Hi, I'm JD, and this is **Fog Mailboat** — a hidden-information maritime delivery game built on FHEVM.
  > Four harbor docks show their mailbag counts — five, one, one, and two — and exactly one dock is secretly closed by fog.
  > On a transparent blockchain, anyone could read storage before sailing and pick the best two clear docks every round. With encrypted on-chain state, the fog stays genuinely hidden — even from the player."

---

### Segment 2 · Live End-to-End Round (`0:20 – 1:50`, 90s)

#### Beat 2A · Choose Sonar Axis & Draw On-Chain Encrypted Fog (`0:20 – 0:42`, 22s)
- **Click**: Highlight **North / South Sweep** -> click **`Start Round #1 · Cast Encrypted Fog (Tx 1/3)`** -> confirm in MetaMask.
- **Spoken Script**:
  > "Before leaving port, I pick one sonar sweep axis — North/South — and send transaction one.
  > Inside `startRound`, the contract draws the fogged dock on-chain with `FHE.randEuint8(4)` and computes a single 1-bit encrypted sonar clue.
  > Look at the ACL in the receipt panel on the right: `fogDock` is contract-only — not even my wallet can decrypt it. Only the 1-bit clue is granted to me via `FHE.allow`."

#### Beat 2B · Private 1-Bit User Decryption (`0:42 – 1:02`, 20s)
- **Click**: Click **`Sign & Decrypt 1-Bit Sonar Clue (EIP-712 · 0 Gas)`** -> sign EIP-712 typed data in MetaMask.
- **Spoken Script**:
  > "Next, I sign one off-chain EIP-712 message — zero gas — to privately decrypt my 1-bit clue through the Relayer.
  > *(Pause 1s as fog mist animates across one half of the chart)*
  > The sonar echo tells me the fog is in the North half — either NW or NE — without revealing which one."

#### Beat 2C · The Genuine Risk/Reward Dilemma & Route Lock (`1:02 – 1:28`, 26s)
- **Click**: Hover over **Safe Channel (SW + SE = +3 guaranteed)**, then click **Fog Gamble (NW + SE = +7 or 0, EV 3.5)** (or click `NW` then `SE` directly on the SVG chart) -> click **`Lock 2-Dock Route On-Chain (Tx 2/3)`** -> confirm in MetaMask.
- **Spoken Script**:
  > "Now comes the real decision that only hidden state creates.
  > I can play safe in the clear South half for three guaranteed mailbags, or gamble across the foggy North half — NW plus SE — for seven mailbags if NW is clear, or zero if I hit the fog and turn back.
  > Expected value favors the gamble, so I lock NW and SE on-chain. Only after my route is permanently locked does `commitRoute` call `FHE.makePubliclyDecryptable` on the fog handle."

#### Beat 2D · KMS Proof Verification & Reveal (`1:28 – 1:50`, 22s)
- **Click**: Click **`Verify KMS Proof & Reveal Harbor Fog (Tx 3/3)`** -> confirm in MetaMask.
- **Spoken Script**:
  > "Finally, transaction three fetches the public decryption proof from the KMS and calls `revealAndScore`.
  > The contract runs `FHE.checkSignatures` directly against the original ciphertext handle — any forged cleartext or tampered proof reverts — and scores the round deterministically.
  > *(React naturally to the live outcome: e.g., 'Fog was at NE — seven mailbags delivered!' or 'Hit the fog at NW — zero mailbags, turnback!')*"

---

### Segment 3 · Deterministic Verification & Honest UX Telemetry (`1:50 – 2:30`, 40s)

- **On Screen**: Scroll/point to the **Receipt & Audit** panel on the right, then click one Sepolia Etherscan tx link (or flash the verified deterministic audit box).
- **Click**: Point to:
  1. `Deterministic Score Audit Passed` box (`NW(5) + SE(2) = 7` or collision `= 0`).
  2. `FHEVM UX Telemetry` box (`Total Gas`, `1 EIP-712 Decrypt Sig`, `Wait Time`).
  3. Click Etherscan `tx ↗` link to show real Sepolia event logs (`RoundStarted`, `RouteCommitted`, `RoundRevealed`).
- **Spoken Script**:
  > "Every round is independently auditable. In the Receipt Explorer, any judge can verify the original `fogHandle`, my locked route, the KMS signature proof, and recompute the exact score from the public Sepolia transaction receipts.
  > We also surface full FHEVM UX telemetry right in the UI — three transactions, exactly one wallet decrypt signature per round, live gas, and exact Relayer wait time — because making encrypted UX transparent is just as important as the cryptography."

---

### Segment 4 · Close (`2:30 – 2:50`, 20s)

- **On Screen**: Return to the main Harbor Chart showing the updated Captain Voyage KPIs and bottom disclaimer.
- **Click**: Optional 2-second click on **`Leaderboard`** tab.
- **Spoken Script**:
  > "**Fog Mailboat** is deployed on Sepolia with full smart contract unit tests proving ACL isolation, randomness bounds, route immutability, and KMS proof rejection — plus an instant Simulation Preview mode anyone can try right away.
  > All links to the live demo, smart contract, and source code are in the description. Thanks for watching!"

---

## Post-Recording Verification Checklist

- [ ] Total video duration is **≤ 3:00** (ideally 2:40–2:55).
- [ ] Spoken exclusively by JD (real human voice, zero AI voice/avatar).
- [ ] Video shows a complete end-to-end round + deterministic score audit.
- [ ] Footer disclaimer (`This project is not audited, endorsed or operated by Zama. Use at your own risk.`) is visible on screen.
- [ ] Uploaded to **X** (preferred), **YouTube**, or **Loom**.
