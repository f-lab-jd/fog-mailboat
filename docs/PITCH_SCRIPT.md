# Fog Mailboat — 3-Minute Pitch Script & Screen Cue Sheet

> **Recording rules (from the official Season 5 page):** "3-minute video pitch (real-person pitch only; AI-generated video or voice will not be considered)".
> JD records with JD's own voice. No AI voice, no voice clone (ElevenLabs or similar), no AI avatar.
>
> **Do not record until:** the contract is live on Sepolia (`npm run deploy:sepolia`), one full voyage has been played in the hosted app in **Sepolia FHEVM Live** mode, and the Vercel demo points at that address.

## Target

- Spoken words: **~300**. At a calm 120–130 words per minute that is **about 2:20–2:30**.
- Final cut: **2:30–2:45**. Cut out every wallet / block wait in the edit. Hard cap 3:00.
- Speaking style: short sentences, one idea each. Read it slowly. Pauses are fine. It is OK to read from the screen.
- Words that are easy to trip on, with a simple way to say them:
  - **FHE** — say the letters: "F. H. E."
  - **FHEVM** — "F. H. E. V. M."
  - **Sepolia** — "seh-POH-lee-uh"
  - **Etherscan** — "EE-ther-scan"
  - **encrypted** — "en-KRIP-ted"

## Pre-recording setup

1. Browser at 1440×900, zoom 100%, bookmarks bar hidden.
2. Tab 1: hosted Fog Mailboat in **Sepolia FHEVM Live** mode, wallet connected, fresh test wallet (so Leg 1 opens on the NW 5 · NE 1 · SW 1 · SE 2 chart).
3. Tab 2: the contract on Sepolia Etherscan.
4. Practise once. If Leg 2 sinks in the real take, keep it. A sinking hold is the best moment in the game.

---

## Script (say the lines in quotes)

### 1. Hook — `0:00–0:15` (≈35 words)

**Screen:** harbor chart, Leg 1 of 5.

> "Hi, I'm JD. This is Fog Mailboat.
> You run a mail boat through a foggy harbor.
> One dock is hidden in fog. Sail into it, and you lose everything on board.
> Nobody knows where the fog is. Not me. Not the house. Not the chain."

### 2. Rules — `0:15–0:35` (≈50 words)

**Screen:** point at the three KPI boxes (At Sea, Pings, Leg), then the three sonar cards.

> "A voyage has five legs.
> Each leg, you pick two docks and collect their mail.
> Before you sail, you can ping the sonar. It tells you one thing: which half of the harbor has the fog.
> You only get three pings per voyage.
> Or you sail blind, for double mail."

### 3. Live play on Sepolia — `0:35–1:40` (≈110 words)

**Leg 1.** Click **North / South Sweep** → **Ping & Sail Leg 1** → confirm in wallet *(cut the wait)*.

> "Leg one. I ping north-south. That sends one transaction.
> The contract draws the fog with an encrypted random number. The fog stays encrypted."

Click **Sign & Decrypt 1-Bit Sonar Clue** → sign *(cut the wait)*.

> "Now I sign once, for free. Only my wallet can read this one bit."
> *(read the result)* "Fog is in the north."

Click **Safe Channel** → **Lock 2-Dock Route** → confirm → **Verify KMS Proof & Reveal** → confirm *(cut the waits)*.

> "I take the safe pair and lock my route. Only after my route is locked can the fog be opened. The contract checks the proof and pays me."

**Leg 2.** Click **Push On** → **Sail Blind** → pick the two biggest docks → lock → reveal *(cut the waits)*.

> "Now the real choice. I have mail in the hold. I can go home and bank it, or push on.
> I push on, and I sail blind for double."
> *(If it lands:)* "It cleared. Double mail."
> *(If it sinks:)* "Fog. The whole hold is gone. That's the game."

### 4. Why this needs FHE — `1:40–2:15` (≈65 words)

**Screen:** click **Why FHE?** for two seconds, then close it.

> "On a normal blockchain, this game breaks.
> The fog would sit in public storage. Anyone could read it and never sink.
> With F. H. E., the fog is drawn inside my own transaction, and it stays encrypted.
> No oracle, no trusted house. Nobody can read it, not even the contract owner.
> I get one bit, only for me. And the fog opens only after my route is locked."

### 5. Proof — `2:15–2:35` (≈40 words)

**Screen:** Receipt & Audit panel (Deterministic Score Audit Passed) → click a tx link → Etherscan tab for two seconds.

> "Every leg is verifiable. The receipt links every transaction on Etherscan.
> Anyone can recompute the score from public events.
> The contract has twelve tests. They cover the random draw, the access rules, fake proofs, and the voyage rules."

### 6. Close — `2:35–2:45` (≈20 words)

**Screen:** harbor chart with the disclaimer footer visible.

> "Fog Mailboat. Push your luck, in a fog nobody can see through.
> Links are below. Thanks for watching."

---

## After recording

- [ ] Length 2:30–2:45, never over 3:00.
- [ ] JD's real voice only. No AI voice, no voice clone, no AI video.
- [ ] Recorded in **Sepolia FHEVM Live** mode, not Simulation Preview.
- [ ] Disclaimer footer visible at least once: "This project is not audited, endorsed or operated by Zama. Use at your own risk."
- [ ] Upload to X (attach to the thread's first post), YouTube or Loom.
