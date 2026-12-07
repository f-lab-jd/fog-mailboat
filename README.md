# Fog Mailboat

> **Disclaimer:** This project is not audited, endorsed or operated by Zama. Use at your own risk.

**Fog Mailboat** is a confidential hidden-information maritime delivery game powered by FHEVM. Four harbor docks display public mailbag counts (`NW`, `NE`, `SW`, `SE`), while **one dock is secretly closed by dense fog** generated on-chain via `FHE.randEuint8(4)` — hidden from RPC observers, validators, and even the player.

Players fire **one sonar ping** along either the North/South or East/West axis, receive **only a 1-bit encrypted clue** authorized exclusively to their wallet via `FHE.allow`, and then face a genuine risk/reward decision before locking a 2-dock route on-chain and verifying the KMS decryption proof deterministically.

---

## Visual Walkthrough

| 1. Opening Harbor Chart & Sonar Selection | 2. 1-Bit Encrypted Clue & Risk/Reward Plotting | 3. KMS Proof Reveal & Deterministic Audit |
|---|---|---|
| ![Opening Harbor Chart](docs/screenshots/01-harbor-start.png) | ![Clue and Route Planning](docs/screenshots/02-clue-and-route-planning.png) | ![KMS Reveal and Audit](docs/screenshots/03-kms-reveal-and-audit.png) |

---

## Why This Game Could Not Exist on a Transparent Blockchain

Consider the canonical opening harbor chart: **`NW = 5`, `NE = 1`, `SW = 1`, `SE = 2`**.

- **On a transparent EVM chain (broken):** Every storage slot and transaction trace is public. Before leaving port, anyone reading state knows which dock is fogged and simply picks the highest two clear docks (e.g., `NW + SE = 7` or `NW + NE = 6`) with 100% certainty. The entire game collapses.
- **With FHEVM (Fog Mailboat):**
  1. `startRound(axis)` draws `euint8 fogDock = FHE.randEuint8(4)` on-chain with **contract-only ACL** (`FHE.allowThis(fogDock)` — never `FHE.allow(fogDock, player)`).
  2. The contract homomorphically computes a **1-bit encrypted clue** (`ebool sonarClue`) and grants user-decryption permission **only to the player** (`FHE.allow(sonarClue, msg.sender)`).
  3. If the North/South sonar reports *"Fog is in the North half `{NW, NE}`"*, the captain faces a genuine strategic dilemma:
     - **Safe Channel (`SW + SE`)**: `1 + 2 = 3` mailbags **guaranteed (100%)**.
     - **Fog Gamble (`NW + SE`)**: `5 + 2 = 7` mailbags if `NW` is clear (**50%**), or **0 mailbags (turnback)** if `NW` is fogged (**50%**) — expected value `3.5 > 3.0`.
  4. Only **after** `commitRoute(roundId, dockA, dockB)` permanently locks the 2-dock course on-chain does the contract call `FHE.makePubliclyDecryptable(fogDock)`.
  5. `revealAndScore(roundId, clearFogDock, decryptionProof)` verifies the KMS signature bundle against the original ciphertext handle via `FHE.checkSignatures(...)` and computes the score deterministically.

---

## FHEVM Architecture & Cryptographic Flow

```mermaid
sequenceDiagram
    actor Player
    participant Web as Fog Mailboat UI
    participant Contract as FogMailboat.sol (FHEVM)
    participant KMS as Relayer & KMS

    Player->>Web: Choose Sonar Axis (North/South or East/West)
    Web->>Contract: Tx 1 · startRound(axis)
    Note over Contract: fogDock = FHE.randEuint8(4)<br/>sonarClue = homomorphic 1-bit half check<br/>ACL: fogDock=contract-only, sonarClue=player-only
    Contract-->>Web: Emit RoundStarted(fogHandle, clueHandle, mailbags)

    Web->>Player: Request 1 EIP-712 Signature (0 gas)
    Player-->>Web: EIP-712 Signed User-Decrypt Permit
    Web->>KMS: userDecrypt(clueHandle)
    KMS-->>Web: Clear 1-bit Clue (e.g. "Fog in NORTH")

    Player->>Web: Choose 2 Docks (Safe vs Gamble)
    Web->>Contract: Tx 2 · commitRoute(roundId, dockA, dockB)
    Note over Contract: Lock route immutably<br/>FHE.makePubliclyDecryptable(fogDock)
    Contract-->>Web: Emit RouteCommitted(dockA, dockB, fogHandle)

    Web->>KMS: publicDecrypt([fogHandle])
    KMS-->>Web: clearFogDock + decryptionProof
    Web->>Contract: Tx 3 · revealAndScore(roundId, clearFogDock, proof)
    Note over Contract: FHE.checkSignatures(handles, abi.encode(clearFogDock), proof)<br/>Deterministic score & leaderboard update
    Contract-->>Web: Emit RoundRevealed(clearFogDock, score, hitFog)
```

### Confidentiality & Security Guarantees (Proven by Automated Tests)

| Invariant | Enforcement Mechanism | Verified In |
|---|---|---|
| Uniform secret fog draw in `[0, 3]` | `FHE.randEuint8(4)` on-chain | `test/FogMailboat.test.ts` |
| Player cannot decrypt `fogDock` early | `FHE.allowThis(fogDock)` only (never `allow` to player) | `test/FogMailboat.test.ts` |
| Other users cannot decrypt player's 1-bit clue | `FHE.allow(sonarClue, msg.sender)` only | `test/FogMailboat.test.ts` |
| Public decryption blocked before route lock | `FHE.makePubliclyDecryptable` called only inside `commitRoute` | `test/FogMailboat.test.ts` |
| Route cannot be changed after commit/reveal | Strict `RoundStatus` state machine (`Active → RouteCommitted → Revealed`) | `test/FogMailboat.test.ts` |
| Forged cleartext / tampered KMS proof rejected | `FHE.checkSignatures(handles, abi.encode(clearFogDock), proof)` | `test/FogMailboat.test.ts` |
| Independent judge score audit | Pure `computeScore(mailbags, dockA, dockB, clearFogDock)` + event logs | `test/FogMailboat.test.ts` & UI Receipt Explorer |

---

## Gas & FHEVM UX Telemetry

To address real-world FHEVM UX transparency (transaction count, decrypt signatures, and latency), the web app includes a live **Verifiable Round Receipt Explorer** measuring every step.

Measured on Hardhat FHEVM (`contracts/FogMailboat.sol`, Solidity `0.8.24`, Cancun EVM, optimizer 200 runs):

| Step | Action | Gas Used (Measured) | Wallet Signatures |
|---|---|---:|---|
| Contract Deploy | `FogMailboat` deployment | `2,441,300` | 1 deploy tx |
| Tx 1 | `startRound(axis)` (`FHE.randEuint8(4)` + 1-bit clue + ACL) | `~361k – 475k` | 1 tx |
| Off-chain | Private 1-bit clue `userDecrypt` | `0` | **1 EIP-712 sig** |
| Tx 2 | `commitRoute(roundId, dockA, dockB)` + `makePubliclyDecryptable` | `~77,620` | 1 tx |
| Off-chain | `publicDecrypt([fogHandle])` | `0` | 0 sigs |
| Tx 3 | `revealAndScore(roundId, clearFogDock, proof)` (`FHE.checkSignatures`) | `~110k – 115k` | 1 tx |
| **Full Round Total** | **3 on-chain txs + 1 private decrypt sig** | **`~550k – 667k`** | **3 txs + 1 EIP-712** |

---

## Quick Start (Local Development & Verification)

### Prerequisites
- Node.js `>= 20` (tested on Node `v22.23.5`)
- npm `>= 10`

### 1. Install Dependencies
```bash
npm install
npm --prefix frontend install
```

### 2. Compile & Run Full FHEVM Contract Test Suite
```bash
npm run compile
npm test
```
Expected result: **8 passing** tests covering randomness, strict ACL isolation, safe vs gamble payoff math, route immutability, forged KMS proof rejection, multi-round streaks, and leaderboard ranking.

### 3. Run End-to-End Local Hardhat FHEVM Node Playtest
In terminal 1, start the local Hardhat FHEVM node:
```bash
npm run node
```
In terminal 2, deploy locally and execute a 3-round FHEVM playtest:
```bash
npm run deploy:local
npm run playtest:e2e
```

### 4. Run the Maritime Chart Web App
```bash
npm run test:web   # Frontend domain & audit math unit tests (6 passing)
npm run build:web  # Production TypeScript + Vite build
npm run dev:web    # Opens http://localhost:5173
```
The web app launches in **Simulation Preview** mode (clearly labeled) so judges and players can immediately experience the full gameplay loop and Receipt Explorer without needing a wallet. Toggle **Sepolia FHEVM Live** in the header to connect a Sepolia wallet and play directly against a deployed contract.

---

## 1-Command Sepolia Testnet Deployment

> **Submission Naming Rule:** Keep the public GitHub repository name, project title, and deployed demo URL strictly as **`fog-mailboat`** — never include `"zama"` in the project name, repository name, or domain.

1. Copy `.env.example` to `.env` and fill in your funded **test-only** Sepolia wallet key (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
   ```env
   SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
   DEPLOYER_PRIVATE_KEY=0xYOUR_SEPOLIA_TEST_KEY
   ETHERSCAN_API_KEY=YOUR_ETHERSCAN_KEY
   ```
2. Deploy `FogMailboat` to Ethereum Sepolia in one command:
   ```bash
   npm run deploy:sepolia
   ```
   The script writes deployment metadata to `deployments/sepolia.json` and syncs the ABI to `frontend/src/abi/FogMailboat.json`.
3. Verify on Sepolia Etherscan:
   ```bash
   npx hardhat verify --network sepolia <DEPLOYED_CONTRACT_ADDRESS>
   ```
4. Point the frontend at your Sepolia contract (or paste it directly in the **Sepolia FHEVM Live** header bar):
   ```bash
   echo "VITE_CONTRACT_ADDRESS=<DEPLOYED_CONTRACT_ADDRESS>" > frontend/.env.local
   npm run build:web
   ```

---

## Repository Structure

```text
├── contracts/
│   └── FogMailboat.sol           # Core FHEVM confidential game contract
├── test/
│   └── FogMailboat.test.ts       # Comprehensive FHEVM mock cryptographic & gameplay tests
├── scripts/
│   ├── deploy.ts                 # 1-command localhost / Sepolia deployer + ABI sync
│   └── playtest-e2e.ts           # 3-round local Hardhat FHEVM node playtest & telemetry
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── HarborChart.tsx       # Hand-crafted interactive SVG maritime chart
│   │   │   ├── ReceiptExplorer.tsx   # Verifiable FHE receipt, KMS audit & UX telemetry
│   │   │   └── HowFheWorksModal.tsx  # Transparent chain vs FHEVM visual explainer
│   │   ├── lib/
│   │   │   ├── game.ts               # Shared deterministic harbor math & EV helpers
│   │   │   ├── fhevmClient.ts        # Live Sepolia EIP-1193 + Relayer SDK integration
│   │   │   ├── simulationEngine.ts   # Local Simulation Preview FHEVM mirror
│   │   │   └── game.test.ts          # Vitest frontend domain tests
│   │   └── App.tsx
│   └── package.json
├── docs/
│   ├── PITCH_SCRIPT.md           # 2m 50s real-human JD live pitch script & click cue sheet
│   ├── X_THREAD_DRAFT.md         # X launch thread draft (@zama, #ZamaDeveloperProgram)
│   └── screenshots/              # Verified UI screenshots
└── hardhat.config.ts
```

---

## Submission Materials

- **Live Pitch Script (2m 50s, real human recording guide):** [docs/PITCH_SCRIPT.md](docs/PITCH_SCRIPT.md)
- **X Launch Thread Draft:** [docs/X_THREAD_DRAFT.md](docs/X_THREAD_DRAFT.md)

---

## Disclaimer

> This project is not audited, endorsed or operated by Zama. Use at your own risk.
