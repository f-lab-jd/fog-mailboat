# Fog Mailboat — Live Pitch Script & Demo Cue Sheet (Target: 2m 30s)

> **Recording Gate — DO NOT RECORD UNTIL LIVE SEPOLIA DEPLOY IS COMPLETE**
> 1. Deploy `FogMailboat.sol` to Ethereum Sepolia (`npm run deploy:sepolia`) and verify on Sepolia Etherscan.
> 2. Host the frontend (`frontend/dist`) under a clean `fog-mailboat` URL (never include `"zama"` in the project title, GitHub repo name, or demo domain).
> 3. **Real human pitch only**: Record with JD's own voice. AI-generated video or voice is strictly disqualified.
> 4. **Hard time cap**: Maximum **3:00**. Spoken script below is **~325 words** (~2m 20s – 2m 35s natural pace). **Jump-cut or 4x speed-up** Sepolia block confirmation and Relayer decryption waits in post-edit so the final video lands safely around **2:30 – 2:45**.
> 5. **Approved hosting**: **X (preferred)**, **YouTube**, or **Loom**.

---

## Pre-Recording Setup

1. Open the hosted **Fog Mailboat** app (`Sepolia FHEVM Live` mode) at 1440×900, 100% zoom, bookmarks bar hidden, footer disclaimer visible.
2. Connect a fresh Sepolia test wallet so Round #1 opens on the canonical **`NW=5, NE=1, SW=1, SE=2`** harbor chart.
3. Keep a second tab open on the verified **FogMailboat** Sepolia Etherscan page, and a third tab open on `contracts/FogMailboat.sol` lines **180–346** (`startRound`, `commitRoute` + `FHE.makePubliclyDecryptable`, `revealAndScore` + `FHE.checkSignatures`).

---

## Beat-by-Beat Script & Click Cue Sheet (~325 Spoken Words)

### 1. Opening Hook — Why FHE Is Essential (`0:00 – 0:20`, ~48 words)
- **On Screen**: Opening Harbor Chart (`NW=5, NE=1, SW=1, SE=2`).
- **Spoken Script**:
  > "Hi, I'm JD, and this is **Fog Mailboat** — a hidden-information maritime delivery game on Sepolia FHEVM.
  > Four docks show their mailbags — five, one, one, and two — and one dock is secretly closed by fog.
  > On a transparent chain, anyone reads storage before sailing. With FHEVM, the fog stays hidden even from me."

### 2. Live Sepolia Round (`0:20 – 1:40`, ~185 words)

#### 2A · Sonar Axis & Encrypted Fog Draw (`0:20 – 0:40`)
- **Click**: Select **North / South Sweep** → click **`Start Round #1 · Cast Encrypted Fog (Tx 1/3)`** → confirm in MetaMask *(jump-cut block confirmation)*.
- **Spoken Script**:
  > "I pick North/South sonar and send transaction one.
  > `startRound` draws the closed dock on-chain via `FHE.randEuint8(4)` with contract-only ACL, so nobody — not even my wallet — can decrypt it.
  > Only a 1-bit encrypted sonar clue is authorized to me with `FHE.allow`."

#### 2B · Private 1-Bit User Decryption (`0:40 – 0:58`)
- **Click**: Click **`Sign & Decrypt 1-Bit Sonar Clue (EIP-712 · 0 Gas)`** → sign EIP-712 permit *(jump-cut Relayer wait)*.
- **Spoken Script**:
  > "One zero-gas EIP-712 signature privately decrypts that single bit through the Relayer.
  > *(If echo = NORTH):* Fog is in the North half — either NW or NE — without revealing which one."
  > *(Fallback if echo = SOUTH):* "Fog is in the South half — SW or SE — so the North half is clear, while crossing South into SE is a 50/50 gamble for seven."

#### 2C · Risk/Reward Decision & Route Lock (`0:58 – 1:20`)
- **Click**: Highlight Safe vs. Gamble presets → click **Fog Gamble (`NW + SE`)** (or Safe if South echo) → click **`Lock 2-Dock Route On-Chain (Tx 2/3)`** → confirm *(jump-cut confirmation)*.
- **Spoken Script**:
  > "Now comes the real decision: take the guaranteed safe channel, or gamble across the foggy half — NW plus SE — for seven mailbags or zero on turnback.
  > Expected value favors the gamble, so I lock NW and SE. Only after my course is locked does `commitRoute` call `FHE.makePubliclyDecryptable`."

#### 2D · KMS Proof Verification & Reveal (`1:20 – 1:40`)
- **Click**: Click **`Verify KMS Proof & Reveal Harbor Fog (Tx 3/3)`** → confirm *(jump-cut Relayer + tx confirmation)*.
- **Spoken Script**:
  > "Transaction three submits the KMS public decryption proof to `revealAndScore`.
  > The contract checks `FHE.checkSignatures` against the original ciphertext handle — any forged value reverts — and scores the round deterministically.
  > *(React to live outcome: e.g., 'Fog was at NE — seven mailbags delivered!' or 'Fog at NW — turnback for zero!')"*

### 3. Deterministic Audit & UX Telemetry (`1:40 – 2:15`, ~62 words)
- **Click**: Point to **Receipt & Audit** panel (`Deterministic Score Audit Passed`, `Total Gas`, `1 EIP-712`, `Wait Time`), click Step 4 Etherscan `tx ↗`, and optionally flash `contracts/FogMailboat.sol` lines **180–346**.
- **Spoken Script**:
  > "Every round is independently auditable. In the Receipt Explorer, any judge can follow the Sepolia transaction links, inspect the original fog handle, and recompute the exact score from public events.
  > We also surface live gas, wait time, and decrypt signature counts — three transactions and one signature per round — so encrypted UX stays completely transparent."

### 4. Close (`2:15 – 2:30`, ~30 words)
- **On Screen**: Main Harbor Chart with updated voyage KPIs and bottom footer disclaimer visible.
- **Spoken Script**:
  > "**Fog Mailboat** ships with full FHEVM unit tests, live Sepolia gameplay, and an instant browser Simulation Preview.
  > Links to the demo, contract, and source code are below. Thanks for watching!"

---

## Final Pre-Upload Check

- [ ] Final edited video length is **≤ 3:00** (target **2:30 – 2:45**).
- [ ] Real human voice by JD only (zero AI voice/video).
- [ ] Recorded against the **live Sepolia contract** (not Simulation Preview).
- [ ] Footer disclaimer (`This project is not audited, endorsed or operated by Zama. Use at your own risk.`) is visible on screen.
- [ ] Hosted on **X**, **YouTube**, or **Loom**.
