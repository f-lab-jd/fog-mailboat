// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title FogMailboat
 * @notice Confidential hidden-information maritime delivery game powered by FHEVM.
 *         Four harbor docks (NW=0, NE=1, SW=2, SE=3) display public mailbag counts,
 *         while exactly one dock is secretly closed by fog via on-chain FHE.randEuint8(4).
 *
 *         Game Loop (3 transactions + 1 private EIP-712 clue decryption):
 *           1. startRound(axis)       - Draws secret fog dock on-chain, computes a 1-bit
 *                                       encrypted sonar clue, grants user-decrypt ACL ONLY
 *                                       to the player for that 1-bit clue (never for fogDock).
 *           2. [Off-chain]            - Player signs EIP-712 request to decrypt their 1-bit clue.
 *           3. commitRoute(id, a, b)  - Player locks a 2-dock route on-chain; only then does
 *                                       the contract call FHE.makePubliclyDecryptable(fogDock).
 *           4. revealAndScore(...)    - Anyone submits KMS public decryption proof; contract
 *                                       verifies FHE.checkSignatures against the original
 *                                       ciphertext handle and deterministically scores the round.
 *
 *         Voyage layer (push-your-luck):
 *           - A voyage is up to VOYAGE_LEGS (5) rounds ("legs"). Delivered mailbags ride in an
 *             unbanked cargo hold (`cargoAtSea`) until the captain calls bankCargo().
 *           - Hitting the fog sinks the WHOLE unbanked hold, not just that leg.
 *           - Each voyage carries only SONAR_CHARGES (3) pings. A leg can sail Blind
 *             (no clue) for BLIND_MULTIPLIER (2x) mailbags.
 *           - Only banked cargo counts toward totalScore and the leaderboard.
 *
 * @dev Disclaimer: This project is not audited, endorsed or operated by Zama. Use at your own risk.
 */
contract FogMailboat is ZamaEthereumConfig {
    // -------------------------------------------------------------------------
    // Constants & Types
    // -------------------------------------------------------------------------

    uint8 public constant DOCK_NW = 0;
    uint8 public constant DOCK_NE = 1;
    uint8 public constant DOCK_SW = 2;
    uint8 public constant DOCK_SE = 3;
    uint8 public constant DOCK_COUNT = 4;

    uint8 public constant NO_DOCK = 255;

    uint8 public constant VOYAGE_LEGS = 5;
    uint8 public constant SONAR_CHARGES = 3;
    uint8 public constant BLIND_MULTIPLIER = 2;

    enum SonarAxis {
        NorthSouth, // 0: clue == true => Fog in North {NW, NE}; false => Fog in South {SW, SE}
        EastWest,   // 1: clue == true => Fog in West  {NW, SW}; false => Fog in East  {NE, SE}
        Blind       // 2: no sonar ping, no clue; leg pays BLIND_MULTIPLIER x mailbags
    }

    enum RoundStatus {
        None,
        Active,         // Secret fog drawn + 1-bit clue authorized to player; awaiting route lock
        RouteCommitted, // 2-dock route locked + fog marked publicly decryptable; awaiting KMS proof
        Revealed        // KMS signature verified on-chain + deterministic score recorded
    }

    struct Round {
        uint256 id;
        address player;
        uint32 playerRoundIndex;
        SonarAxis sonarAxis;
        RoundStatus status;
        uint8[4] mailbags; // [NW, NE, SW, SE]
        uint8 dockA;
        uint8 dockB;
        uint8 revealedFogDock;
        uint16 score;
        bool hitFog;
        uint64 startedAt;
        uint64 committedAt;
        uint64 revealedAt;
        euint8 fogDock;
        ebool sonarClue;
    }

    struct RoundView {
        uint256 id;
        address player;
        uint32 playerRoundIndex;
        SonarAxis sonarAxis;
        RoundStatus status;
        uint8[4] mailbags;
        uint8 dockA;
        uint8 dockB;
        uint8 revealedFogDock;
        uint16 score;
        bool hitFog;
        uint64 startedAt;
        uint64 committedAt;
        uint64 revealedAt;
        bytes32 fogHandle;
        bytes32 clueHandle;
    }

    struct PlayerStats {
        uint32 roundsStarted;
        uint32 roundsCompleted;
        uint32 successfulDeliveries;
        uint32 fogTurnbacks;
        uint32 totalScore;
        uint16 bestRoundScore;
        uint16 currentStreak;
        uint16 bestStreak;
    }

    struct VoyageState {
        uint8 legsSailed;       // legs delivered in the current voyage (0..VOYAGE_LEGS-1)
        uint8 pingsUsed;        // sonar charges spent in the current voyage
        uint16 cargoAtSea;      // unbanked mailbags; lost entirely on a fog hit
        uint32 voyagesBanked;   // voyages that reached port via bankCargo / final leg
        uint32 voyagesSunk;     // voyages lost to fog
        uint32 cargoLost;       // total mailbags lost to fog across voyages
        uint16 bestVoyage;      // largest single banked voyage
    }

    struct LeaderboardEntry {
        address player;
        uint32 totalScore;
        uint32 roundsCompleted;
        uint32 successfulDeliveries;
        uint16 bestRoundScore;
        uint16 bestStreak;
    }

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------

    error ActiveRoundInProgress(uint256 activeRoundId);
    error RoundNotFound(uint256 roundId);
    error NotRoundPlayer(address caller, address expectedPlayer);
    error InvalidRoundStatus(RoundStatus current, RoundStatus expected);
    error InvalidDockIndex(uint8 dock);
    error DuplicateDockSelection(uint8 dock);
    error InvalidRevealedFogDock(uint8 fogDock);
    error NoSonarChargesLeft();
    error NothingToBank();

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event RoundStarted(
        uint256 indexed roundId,
        address indexed player,
        uint32 indexed playerRoundIndex,
        SonarAxis sonarAxis,
        uint8[4] mailbags,
        bytes32 fogHandle,
        bytes32 clueHandle
    );

    event RouteCommitted(
        uint256 indexed roundId,
        address indexed player,
        uint8 dockA,
        uint8 dockB,
        bytes32 fogHandle
    );

    event RoundRevealed(
        uint256 indexed roundId,
        address indexed player,
        uint8 clearFogDock,
        uint8 dockA,
        uint8 dockB,
        uint16 score,
        bool hitFog,
        uint32 newTotalScore
    );

    event CargoBanked(address indexed player, uint16 cargo, uint8 legsSailed, uint32 newTotalScore);

    event CargoSunk(address indexed player, uint256 indexed roundId, uint16 cargoLost);

    event RoundAbandoned(address indexed player, uint256 indexed roundId);

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    uint256 public nextRoundId = 1;

    mapping(uint256 => Round) private _rounds;
    mapping(address => uint256) public activeRoundByPlayer;
    mapping(address => uint256[]) private _playerRoundIds;
    mapping(address => PlayerStats) private _playerStats;
    mapping(address => VoyageState) private _voyages;

    address[] private _allPlayers;
    mapping(address => bool) private _knownPlayer;

    // -------------------------------------------------------------------------
    // Core Game Flow
    // -------------------------------------------------------------------------

    /**
     * @notice Starts a new voyage round for msg.sender.
     *         Generates the public harbor mailbag manifest, draws a secret fogged dock via
     *         FHE.randEuint8(4), computes a 1-bit encrypted sonar clue along `axis`, and grants
     *         user-decryption permission ONLY for that 1-bit clue to msg.sender.
     * @param axis Sonar sweep orientation: NorthSouth (0) or EastWest (1).
     * @return roundId Newly created round identifier.
     */
    function startRound(SonarAxis axis) external returns (uint256 roundId) {
        uint256 existingActive = activeRoundByPlayer[msg.sender];
        if (existingActive != 0) {
            revert ActiveRoundInProgress(existingActive);
        }

        if (!_knownPlayer[msg.sender]) {
            _knownPlayer[msg.sender] = true;
            _allPlayers.push(msg.sender);
        }

        VoyageState storage voyage = _voyages[msg.sender];
        if (axis != SonarAxis.Blind) {
            if (voyage.pingsUsed >= SONAR_CHARGES) revert NoSonarChargesLeft();
            voyage.pingsUsed += 1;
        }

        PlayerStats storage stats = _playerStats[msg.sender];
        uint32 playerRoundIndex = stats.roundsStarted;
        uint8[4] memory mailbags = previewHarbor(msg.sender, playerRoundIndex);

        // Draw secret fogged dock uniformly in [0, 3] on-chain.
        euint8 fogDock = FHE.randEuint8(DOCK_COUNT);

        // Compute 1-bit encrypted sonar clue homomorphically without revealing fogDock.
        ebool sonarClue; // stays uninitialized (handle 0) on a Blind leg
        if (axis == SonarAxis.NorthSouth) {
            // true => North {NW=0, NE=1}, false => South {SW=2, SE=3}
            sonarClue = FHE.lt(fogDock, FHE.asEuint8(2));
        } else if (axis == SonarAxis.EastWest) {
            // true => West {NW=0, SW=2}, false => East {NE=1, SE=3}
            ebool isNW = FHE.eq(fogDock, FHE.asEuint8(DOCK_NW));
            ebool isSW = FHE.eq(fogDock, FHE.asEuint8(DOCK_SW));
            sonarClue = FHE.or(isNW, isSW);
        }

        // Strict confidentiality ACL:
        // - fogDock is ONLY allowed to this contract (NEVER to msg.sender) until route commitment.
        // - sonarClue is allowed to this contract and msg.sender for private EIP-712 user decryption.
        FHE.allowThis(fogDock);
        if (axis != SonarAxis.Blind) {
            FHE.allowThis(sonarClue);
            FHE.allow(sonarClue, msg.sender);
        }

        roundId = nextRoundId++;
        Round storage r = _rounds[roundId];
        r.id = roundId;
        r.player = msg.sender;
        r.playerRoundIndex = playerRoundIndex;
        r.sonarAxis = axis;
        r.status = RoundStatus.Active;
        r.mailbags = mailbags;
        r.dockA = NO_DOCK;
        r.dockB = NO_DOCK;
        r.revealedFogDock = NO_DOCK;
        r.startedAt = uint64(block.timestamp);
        r.fogDock = fogDock;
        r.sonarClue = sonarClue;

        activeRoundByPlayer[msg.sender] = roundId;
        _playerRoundIds[msg.sender].push(roundId);
        stats.roundsStarted = playerRoundIndex + 1;

        emit RoundStarted(
            roundId,
            msg.sender,
            playerRoundIndex,
            axis,
            mailbags,
            FHE.toBytes32(fogDock),
            FHE.toBytes32(sonarClue)
        );
    }

    /**
     * @notice Permanently locks the player's 2-dock delivery route for an active round,
     *         then authorizes public KMS decryption of the secret fogged dock.
     * @param roundId Round identifier.
     * @param dockA First dock index (0=NW, 1=NE, 2=SW, 3=SE).
     * @param dockB Second distinct dock index (0=NW, 1=NE, 2=SW, 3=SE).
     */
    function commitRoute(uint256 roundId, uint8 dockA, uint8 dockB) external {
        Round storage r = _rounds[roundId];
        if (r.id == 0) revert RoundNotFound(roundId);
        if (r.player != msg.sender) revert NotRoundPlayer(msg.sender, r.player);
        if (r.status != RoundStatus.Active) {
            revert InvalidRoundStatus(r.status, RoundStatus.Active);
        }
        if (dockA >= DOCK_COUNT) revert InvalidDockIndex(dockA);
        if (dockB >= DOCK_COUNT) revert InvalidDockIndex(dockB);
        if (dockA == dockB) revert DuplicateDockSelection(dockA);

        r.dockA = dockA;
        r.dockB = dockB;
        r.status = RoundStatus.RouteCommitted;
        r.committedAt = uint64(block.timestamp);

        // Reveal can ONLY be requested after the route is immutably locked on-chain.
        FHE.makePubliclyDecryptable(r.fogDock);

        emit RouteCommitted(roundId, r.player, dockA, dockB, FHE.toBytes32(r.fogDock));
    }

    /**
     * @notice Verifies the KMS public decryption proof against the original fog ciphertext handle
     *         and deterministically computes and records the round score.
     *         Can be called by the player or any verifier holding a valid KMS proof.
     * @param roundId Round identifier.
     * @param clearFogDock Plaintext fogged dock index (0..3) returned by KMS public decryption.
     * @param decryptionProof Cryptographic KMS signature bundle returned by Zama Relayer.
     */
    function revealAndScore(
        uint256 roundId,
        uint8 clearFogDock,
        bytes calldata decryptionProof
    ) external {
        Round storage r = _rounds[roundId];
        if (r.id == 0) revert RoundNotFound(roundId);
        if (r.status != RoundStatus.RouteCommitted) {
            revert InvalidRoundStatus(r.status, RoundStatus.RouteCommitted);
        }
        if (clearFogDock >= DOCK_COUNT) revert InvalidRevealedFogDock(clearFogDock);

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(r.fogDock);

        // Reverts with InvalidKMSSignatures() if clearFogDock or proof does not match the
        // original on-chain ciphertext handle signed by the KMS committee.
        FHE.checkSignatures(handles, abi.encode(clearFogDock), decryptionProof);

        (uint16 score, bool hitFog) = _legScore(
            r.mailbags,
            r.dockA,
            r.dockB,
            clearFogDock,
            r.sonarAxis == SonarAxis.Blind
        );

        r.revealedFogDock = clearFogDock;
        r.hitFog = hitFog;
        r.score = score;
        r.status = RoundStatus.Revealed;
        r.revealedAt = uint64(block.timestamp);

        if (activeRoundByPlayer[r.player] == roundId) {
            activeRoundByPlayer[r.player] = 0;
        }

        PlayerStats storage stats = _playerStats[r.player];
        VoyageState storage voyage = _voyages[r.player];
        stats.roundsCompleted += 1;

        if (hitFog) {
            uint16 lost = voyage.cargoAtSea;
            voyage.cargoLost += lost;
            voyage.voyagesSunk += 1;
            _resetVoyage(voyage);
            emit CargoSunk(r.player, roundId, lost);
            stats.fogTurnbacks += 1;
            stats.currentStreak = 0;
        } else {
            stats.successfulDeliveries += 1;
            stats.currentStreak += 1;
            if (stats.currentStreak > stats.bestStreak) {
                stats.bestStreak = stats.currentStreak;
            }
            if (score > stats.bestRoundScore) {
                stats.bestRoundScore = score;
            }
            voyage.cargoAtSea += score;
            voyage.legsSailed += 1;
            // Final leg of the voyage docks automatically.
            if (voyage.legsSailed >= VOYAGE_LEGS) {
                _bank(r.player, stats, voyage);
            }
        }

        emit RoundRevealed(
            roundId,
            r.player,
            clearFogDock,
            r.dockA,
            r.dockB,
            score,
            hitFog,
            stats.totalScore
        );
    }

    /**
     * @notice Escape hatch for a leg whose clue cannot be decrypted (e.g. relayer outage).
     *         Only allowed before the route is committed, and it costs the same as hitting
     *         the fog: the whole unbanked hold sinks. So abandoning after reading a bad clue
     *         is never better than sailing. The fog stays sealed forever.
     */
    function abandonRound(uint256 roundId) external {
        Round storage r = _rounds[roundId];
        if (r.id == 0) revert RoundNotFound(roundId);
        if (r.player != msg.sender) revert NotRoundPlayer(msg.sender, r.player);
        if (r.status != RoundStatus.Active) {
            revert InvalidRoundStatus(r.status, RoundStatus.Active);
        }
        r.status = RoundStatus.Revealed;
        r.hitFog = true;
        r.revealedAt = uint64(block.timestamp);
        activeRoundByPlayer[msg.sender] = 0;

        PlayerStats storage stats = _playerStats[msg.sender];
        stats.roundsCompleted += 1;
        stats.fogTurnbacks += 1;
        stats.currentStreak = 0;

        VoyageState storage voyage = _voyages[msg.sender];
        uint16 lost = voyage.cargoAtSea;
        voyage.cargoLost += lost;
        voyage.voyagesSunk += 1;
        _resetVoyage(voyage);
        emit CargoSunk(msg.sender, roundId, lost);
        emit RoundAbandoned(msg.sender, roundId);
    }

    /**
     * @notice Ends the current voyage and moves the unbanked cargo hold into totalScore.
     *         Cannot be called while a leg is still at sea.
     */
    function bankCargo() external {
        if (activeRoundByPlayer[msg.sender] != 0) {
            revert ActiveRoundInProgress(activeRoundByPlayer[msg.sender]);
        }
        VoyageState storage voyage = _voyages[msg.sender];
        if (voyage.cargoAtSea == 0) revert NothingToBank();
        _bank(msg.sender, _playerStats[msg.sender], voyage);
    }

    // -------------------------------------------------------------------------
    // Public Harbor Manifests & Pure Verification Helpers
    // -------------------------------------------------------------------------

    /**
     * @notice Previews the public mailbag counts [NW, NE, SW, SE] for a player's next round.
     *         Round 0 always uses the canonical asymmetric harbor [5, 1, 1, 2] so players
     *         immediately experience the classic 3-guaranteed vs 7-gamble dilemma; subsequent
     *         rounds rotate through curated asymmetric charts where both sonar axis and
     *         safe-vs-gamble decisions meaningfully change expected payoffs.
     */
    function previewNextHarbor(address player) external view returns (uint8[4] memory) {
        return previewHarbor(player, _playerStats[player].roundsStarted);
    }

    /**
     * @notice Deterministically returns the public harbor mailbags for `(player, playerRoundIndex)`.
     */
    function previewHarbor(address player, uint32 playerRoundIndex)
        public
        pure
        returns (uint8[4] memory)
    {
        if (playerRoundIndex == 0) {
            // Canonical opening chart: NW=5, NE=1, SW=1, SE=2
            return [uint8(5), uint8(1), uint8(1), uint8(2)];
        }

        // Curated asymmetric archetypes: [high, flankA, flankB, opposite]
        // Every archetype guarantees a sharp safe-vs-gamble spread (EV gamble > safe floor).
        uint8[4][8] memory archetypes = [
            [uint8(5), uint8(1), uint8(1), uint8(2)],
            [uint8(6), uint8(1), uint8(2), uint8(3)],
            [uint8(5), uint8(2), uint8(1), uint8(3)],
            [uint8(6), uint8(2), uint8(1), uint8(2)],
            [uint8(7), uint8(1), uint8(2), uint8(2)],
            [uint8(5), uint8(1), uint8(2), uint8(4)],
            [uint8(6), uint8(3), uint8(1), uint8(2)],
            [uint8(7), uint8(2), uint8(1), uint8(3)]
        ];

        bytes32 playerSalt = keccak256(abi.encodePacked(player));
        uint8 archetypeOffset = uint8(uint256(playerSalt) % 7); // 0..6 => round 1 is always in 1..7
        uint8 rotOffset = uint8((uint256(playerSalt) >> 8) % 3); // 0..2 => round 1 rotation is always in 1..3

        uint8 archetypeIdx = uint8((uint256(archetypeOffset) + uint256(playerRoundIndex)) % 8);
        uint8 rotation = uint8((uint256(rotOffset) + uint256(playerRoundIndex)) % 4);

        uint8[4] memory base = archetypes[archetypeIdx];
        return _rotateChart(base, rotation);
    }

    /**
     * @notice Pure deterministic audit function so any judge can recompute a round's score
     *         directly from public transaction receipts.
     */
    function computeLegScore(
        uint8[4] calldata mailbags,
        uint8 dockA,
        uint8 dockB,
        uint8 clearFogDock,
        bool blind
    ) external pure returns (uint16 score, bool hitFog) {
        if (dockA >= DOCK_COUNT) revert InvalidDockIndex(dockA);
        if (dockB >= DOCK_COUNT) revert InvalidDockIndex(dockB);
        if (dockA == dockB) revert DuplicateDockSelection(dockA);
        if (clearFogDock >= DOCK_COUNT) revert InvalidRevealedFogDock(clearFogDock);
        return _legScore(mailbags, dockA, dockB, clearFogDock, blind);
    }

    /**
     * @notice Sonar-leg score (no blind multiplier). Kept for backwards-compatible audits.
     */
    function computeScore(
        uint8[4] calldata mailbags,
        uint8 dockA,
        uint8 dockB,
        uint8 clearFogDock
    ) external pure returns (uint16 score, bool hitFog) {
        if (dockA >= DOCK_COUNT) revert InvalidDockIndex(dockA);
        if (dockB >= DOCK_COUNT) revert InvalidDockIndex(dockB);
        if (dockA == dockB) revert DuplicateDockSelection(dockA);
        if (clearFogDock >= DOCK_COUNT) revert InvalidRevealedFogDock(clearFogDock);

        hitFog = (clearFogDock == dockA || clearFogDock == dockB);
        score = hitFog ? 0 : uint16(mailbags[dockA]) + uint16(mailbags[dockB]);
    }

    // -------------------------------------------------------------------------
    // Views & Leaderboard
    // -------------------------------------------------------------------------

    function getRound(uint256 roundId) external view returns (RoundView memory) {
        Round storage r = _rounds[roundId];
        if (r.id == 0) revert RoundNotFound(roundId);
        return _toRoundView(r);
    }

    function getPlayerRoundIds(address player) external view returns (uint256[] memory) {
        return _playerRoundIds[player];
    }

    function getRecentRoundsByPlayer(address player, uint256 limit)
        external
        view
        returns (RoundView[] memory)
    {
        uint256[] storage ids = _playerRoundIds[player];
        uint256 total = ids.length;
        uint256 count = total < limit ? total : limit;
        RoundView[] memory result = new RoundView[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = _toRoundView(_rounds[ids[total - 1 - i]]);
        }
        return result;
    }

    function getVoyage(address player) external view returns (VoyageState memory) {
        return _voyages[player];
    }

    function getPlayerStats(address player) external view returns (PlayerStats memory) {
        return _playerStats[player];
    }

    function totalPlayers() external view returns (uint256) {
        return _allPlayers.length;
    }

    /**
     * @notice Returns up to `maxEntries` captains ranked by total delivered mailbags (descending).
     */
    function getLeaderboard(uint256 maxEntries)
        external
        view
        returns (LeaderboardEntry[] memory)
    {
        uint256 playerCount = _allPlayers.length;
        uint256 count = playerCount < maxEntries ? playerCount : maxEntries;
        LeaderboardEntry[] memory all = new LeaderboardEntry[](playerCount);

        for (uint256 i = 0; i < playerCount; i++) {
            address p = _allPlayers[i];
            PlayerStats storage s = _playerStats[p];
            all[i] = LeaderboardEntry({
                player: p,
                totalScore: s.totalScore,
                roundsCompleted: s.roundsCompleted,
                successfulDeliveries: s.successfulDeliveries,
                bestRoundScore: s.bestRoundScore,
                bestStreak: s.bestStreak
            });
        }

        // Simple selection sort for top-k entries (bounded by maxEntries, view-only)
        for (uint256 i = 0; i < count; i++) {
            uint256 bestIdx = i;
            for (uint256 j = i + 1; j < playerCount; j++) {
                if (
                    all[j].totalScore > all[bestIdx].totalScore ||
                    (all[j].totalScore == all[bestIdx].totalScore &&
                        all[j].bestRoundScore > all[bestIdx].bestRoundScore)
                ) {
                    bestIdx = j;
                }
            }
            if (bestIdx != i) {
                LeaderboardEntry memory tmp = all[i];
                all[i] = all[bestIdx];
                all[bestIdx] = tmp;
            }
        }

        LeaderboardEntry[] memory top = new LeaderboardEntry[](count);
        for (uint256 i = 0; i < count; i++) {
            top[i] = all[i];
        }
        return top;
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    function _legScore(
        uint8[4] memory mailbags,
        uint8 dockA,
        uint8 dockB,
        uint8 clearFogDock,
        bool blind
    ) private pure returns (uint16 score, bool hitFog) {
        hitFog = (clearFogDock == dockA || clearFogDock == dockB);
        if (!hitFog) {
            score = uint16(mailbags[dockA]) + uint16(mailbags[dockB]);
            if (blind) score *= BLIND_MULTIPLIER;
        }
    }

    function _bank(address player, PlayerStats storage stats, VoyageState storage voyage) private {
        uint16 cargo = voyage.cargoAtSea;
        uint8 legs = voyage.legsSailed;
        stats.totalScore += cargo;
        voyage.voyagesBanked += 1;
        if (cargo > voyage.bestVoyage) voyage.bestVoyage = cargo;
        _resetVoyage(voyage);
        emit CargoBanked(player, cargo, legs, stats.totalScore);
    }

    function _resetVoyage(VoyageState storage voyage) private {
        voyage.legsSailed = 0;
        voyage.pingsUsed = 0;
        voyage.cargoAtSea = 0;
    }

    function _rotateChart(uint8[4] memory base, uint8 rotation)
        private
        pure
        returns (uint8[4] memory rotated)
    {
        // Map base [high, flankA, flankB, opposite] onto NW(0), NE(1), SW(2), SE(3)
        // so high and opposite always sit diagonally across from each other.
        if (rotation == 0) {
            return [base[0], base[1], base[2], base[3]]; // high at NW, opposite at SE
        } else if (rotation == 1) {
            return [base[1], base[0], base[3], base[2]]; // high at NE, opposite at SW
        } else if (rotation == 2) {
            return [base[2], base[3], base[0], base[1]]; // high at SW, opposite at NE
        } else {
            return [base[3], base[2], base[1], base[0]]; // high at SE, opposite at NW
        }
    }

    function _toRoundView(Round storage r) private view returns (RoundView memory) {
        return
            RoundView({
                id: r.id,
                player: r.player,
                playerRoundIndex: r.playerRoundIndex,
                sonarAxis: r.sonarAxis,
                status: r.status,
                mailbags: r.mailbags,
                dockA: r.dockA,
                dockB: r.dockB,
                revealedFogDock: r.revealedFogDock,
                score: r.score,
                hitFog: r.hitFog,
                startedAt: r.startedAt,
                committedAt: r.committedAt,
                revealedAt: r.revealedAt,
                fogHandle: FHE.toBytes32(r.fogDock),
                clueHandle: FHE.toBytes32(r.sonarClue)
            });
    }
}
