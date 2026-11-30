// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @title SafeGigEscrow
/// @notice Escrow for creator / freelancer gigs on X Layer. The client locks the full
///         price before work starts. An off-chain AI verifier checks the delivery against
///         the agreed checklist (max 8 items) and signs a verdict (EIP-712). This contract
///         pays the worker price * scoreBps / 10000 and refunds the client the rest.
/// @dev    No owner, no admin, no upgrade path: funds only move by the rules below.
///         UNAUDITED — hackathon build, demo funds only.
///
///         Payout rule (identical to the SafeGig payout circuit, docs/tapeout/CIRCUIT.md):
///             scoreBps = popcount(passMask) * 10000 / itemCount
///         The contract recomputes the score from the signed pass bits and rejects any
///         verdict whose scoreBps does not match, so the result is fully deterministic.
///
///         COMPLETE JOB, COMPLETE PAY: the worker is paid only when EVERY checklist item passes
///         (scoreBps == 10000). Any lower verdict — including items the AI could not open or
///         watch — REJECTS the delivery: no money moves, the AI's report stays onchain as
///         feedback, and the gig reopens (open gigs go back to anyone; a named worker may redo it).
contract SafeGigEscrow is ReentrancyGuard, EIP712 {
    using SafeERC20 for IERC20;

    // ------------------------------------------------------------------ constants
    uint256 public constant MAX_ITEMS = 8;
    uint256 public constant BPS = 10_000;
    uint256 public constant DISPUTE_WINDOW = 24 hours;
    uint256 public constant GRACE = 48 hours;
    uint256 public constant VERDICT_TIMEOUT = 72 hours;
    uint256 public constant FINAL_VERDICT_TIMEOUT = 48 hours;

    bytes32 public constant VERDICT_TYPEHASH = keccak256(
        "Verdict(uint256 gigId,bytes32 deliveryHash,uint16 scoreBps,uint8 passMask,bytes32 itemResultsHash,bool isFinal)"
    );

    // ------------------------------------------------------------------ types
    enum State {
        None,
        Created,
        Funded,
        Accepted,
        Delivered,
        Verified,
        Disputed,
        Paid,
        PartiallyPaid,
        Refunded,
        Cancelled
    }

    struct Gig {
        address client;
        address worker; // address(0) = open gig, first acceptGig claims it
        uint256 price;
        uint64 deadline;
        uint64 deliveredAt;
        uint64 verdictAt;
        uint64 disputedAt;
        uint8 itemCount;
        uint8 passMask;
        uint8 disputeMask;
        uint16 scoreBps;
        bool finalized;
        State state;
        bytes32 checklistHash;
        bytes32 deliveryHash;
        bytes32 itemResultsHash;
        string deliveryURI;
    }

    // ------------------------------------------------------------------ storage
    IERC20 public immutable token;
    address public immutable verifier;
    uint256 public gigCount;
    mapping(uint256 => Gig) private _gigs;
    /// @dev Stored as well as emitted: public RPCs (X Layer testnet: 100-block getLogs cap) make
    ///      event scans impractical, so the UI and verifier read these with plain view calls.
    mapping(uint256 => string) private _metadata; // agreed terms + checklist JSON
    mapping(uint256 => string) private _report; // latest verifier report JSON
    mapping(uint256 => bytes32[]) private _disputeReasons; // reasonHash per dispute() call
    mapping(uint256 => bool) private _openGig; // created with worker == address(0)
    mapping(uint256 => uint256) private _rejections; // incomplete deliveries so far

    // ------------------------------------------------------------------ events
    event GigCreated(
        uint256 indexed gigId,
        address indexed client,
        address indexed worker,
        uint256 price,
        uint64 deadline,
        bytes32 checklistHash,
        uint8 itemCount
    );
    /// @notice Human-readable gig terms (title, description, checklist). keccak256(metadata) == checklistHash.
    event GigMetadata(uint256 indexed gigId, string metadata);
    event GigFunded(uint256 indexed gigId, address indexed client, uint256 amount);
    event GigAccepted(uint256 indexed gigId, address indexed worker);
    event DeliverySubmitted(uint256 indexed gigId, address indexed worker, bytes32 deliveryHash, string deliveryURI);
    /// @notice `report` is the verifier's JSON verdict (per-item pass/fail + evidence).
    ///         keccak256(report) == itemResultsHash, and the hash is covered by the signature.
    event VerdictSubmitted(
        uint256 indexed gigId, uint16 scoreBps, uint8 passMask, bytes32 itemResultsHash, bool isFinal, string report
    );
    event DisputeRaised(uint256 indexed gigId, address indexed by, uint8 itemIndex, bytes32 reasonHash);
    event GigPaid(uint256 indexed gigId, address indexed worker, uint256 workerAmount, uint256 clientAmount, uint16 scoreBps);
    event GigRefunded(uint256 indexed gigId, address indexed client, uint256 amount);
    event GigCancelled(uint256 indexed gigId);
    /// @notice A delivery did not pass every checklist item. Nothing was paid; the gig is open again.
    event DeliveryRejected(uint256 indexed gigId, address indexed worker, uint16 scoreBps, uint256 rejections);

    // ------------------------------------------------------------------ errors
    error InvalidParams();
    error NotClient();
    error NotWorker();
    error NotParty();
    error WrongState(State actual);
    error TooLate();
    error TooEarly();
    error BadSignature();
    error ScoreMismatch();
    error BadMetadata();
    error BadReport();

    constructor(IERC20 token_, address verifier_) EIP712("SafeGig", "1") {
        if (address(token_) == address(0) || verifier_ == address(0)) revert InvalidParams();
        token = token_;
        verifier = verifier_;
    }

    // ------------------------------------------------------------------ views
    function getGig(uint256 gigId) external view returns (Gig memory) {
        return _gigs[gigId];
    }

    function getMetadata(uint256 gigId) external view returns (string memory) {
        return _metadata[gigId];
    }

    function getReport(uint256 gigId) external view returns (string memory) {
        return _report[gigId];
    }

    function getDisputeReasons(uint256 gigId) external view returns (bytes32[] memory) {
        return _disputeReasons[gigId];
    }

    function isOpenGig(uint256 gigId) external view returns (bool) {
        return _openGig[gigId];
    }

    function getRejections(uint256 gigId) external view returns (uint256) {
        return _rejections[gigId];
    }

    /// @notice The deterministic payout rule. Same truth table as the payout circuit.
    function computeScore(uint8 passMask, uint8 itemCount) public pure returns (uint16) {
        if (itemCount == 0 || itemCount > MAX_ITEMS) revert InvalidParams();
        uint256 mask = passMask & ((uint256(1) << itemCount) - 1);
        uint256 count;
        while (mask != 0) {
            count += mask & 1;
            mask >>= 1;
        }
        return uint16((count * BPS) / itemCount);
    }

    function verdictDigest(
        uint256 gigId,
        bytes32 deliveryHash,
        uint16 scoreBps,
        uint8 passMask,
        bytes32 itemResultsHash,
        bool isFinal
    ) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(abi.encode(VERDICT_TYPEHASH, gigId, deliveryHash, scoreBps, passMask, itemResultsHash, isFinal))
        );
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    // ------------------------------------------------------------------ lifecycle
    /// @param checklistHash keccak256 of `metadata` (the agreed terms incl. checklist).
    function createGig(
        bytes32 checklistHash,
        uint8 itemCount,
        uint256 price,
        uint64 deadline,
        address worker,
        string calldata metadata
    ) external returns (uint256 gigId) {
        if (itemCount == 0 || itemCount > MAX_ITEMS) revert InvalidParams();
        if (price == 0 || deadline <= block.timestamp || worker == msg.sender) revert InvalidParams();
        if (keccak256(bytes(metadata)) != checklistHash) revert BadMetadata();

        gigId = ++gigCount;
        Gig storage g = _gigs[gigId];
        g.client = msg.sender;
        g.worker = worker;
        g.price = price;
        g.deadline = deadline;
        g.itemCount = itemCount;
        g.checklistHash = checklistHash;
        g.state = State.Created;
        _metadata[gigId] = metadata;
        if (worker == address(0)) _openGig[gigId] = true;

        emit GigCreated(gigId, msg.sender, worker, price, deadline, checklistHash, itemCount);
        emit GigMetadata(gigId, metadata);
    }

    function fundGig(uint256 gigId) external nonReentrant {
        Gig storage g = _gigs[gigId];
        if (g.state != State.Created) revert WrongState(g.state);
        if (msg.sender != g.client) revert NotClient();
        g.state = State.Funded;
        emit GigFunded(gigId, msg.sender, g.price);
        token.safeTransferFrom(msg.sender, address(this), g.price);
    }

    function acceptGig(uint256 gigId) external {
        Gig storage g = _gigs[gigId];
        if (g.state != State.Funded) revert WrongState(g.state);
        if (block.timestamp > g.deadline) revert TooLate();
        if (g.worker == address(0)) {
            if (msg.sender == g.client) revert NotWorker();
            g.worker = msg.sender;
        } else if (msg.sender != g.worker) {
            revert NotWorker();
        }
        g.state = State.Accepted;
        emit GigAccepted(gigId, msg.sender);
    }

    function cancelGig(uint256 gigId) external nonReentrant {
        Gig storage g = _gigs[gigId];
        if (msg.sender != g.client) revert NotClient();
        State s = g.state;
        if (s != State.Created && s != State.Funded) revert WrongState(s);
        g.state = State.Cancelled;
        emit GigCancelled(gigId);
        if (s == State.Funded) {
            emit GigRefunded(gigId, g.client, g.price);
            token.safeTransfer(g.client, g.price);
        }
    }

    function submitDelivery(uint256 gigId, bytes32 deliveryHash, string calldata deliveryURI) external {
        Gig storage g = _gigs[gigId];
        if (g.state != State.Accepted) revert WrongState(g.state);
        if (msg.sender != g.worker) revert NotWorker();
        if (block.timestamp > g.deadline) revert TooLate();
        if (deliveryHash == bytes32(0) || bytes(deliveryURI).length == 0) revert InvalidParams();
        g.deliveryHash = deliveryHash;
        g.deliveryURI = deliveryURI;
        g.deliveredAt = uint64(block.timestamp);
        g.state = State.Delivered;
        emit DeliverySubmitted(gigId, msg.sender, deliveryHash, deliveryURI);
    }

    /// @notice Submit the AI verifier's signed verdict. Anyone may relay it, but only a
    ///         verdict signed by the authorised `verifier` key is accepted. The signature
    ///         is bound to (chainId, this contract, gigId, deliveryHash, score, bits) so it
    ///         cannot be replayed to another gig, delivery or chain.
    function submitVerdict(
        uint256 gigId,
        uint16 scoreBps,
        uint8 passMask,
        bytes32 itemResultsHash,
        bytes calldata signature,
        string calldata report
    ) external {
        Gig storage g = _gigs[gigId];
        if (g.state != State.Delivered) revert WrongState(g.state);
        if (keccak256(bytes(report)) != itemResultsHash) revert BadReport();
        _checkVerdict(g, gigId, scoreBps, passMask, itemResultsHash, false, signature);
        g.scoreBps = scoreBps;
        g.passMask = passMask;
        g.itemResultsHash = itemResultsHash;
        g.verdictAt = uint64(block.timestamp);
        _report[gigId] = report;
        emit VerdictSubmitted(gigId, scoreBps, passMask, itemResultsHash, false, report);
        if (scoreBps == BPS) {
            g.state = State.Verified; // complete: dispute window, then full payment
        } else {
            _reject(gigId, g); // incomplete: nothing paid, gig reopens
        }
    }

    /// @notice Client or worker disputes ONE named checklist item (call again to add more),
    ///         within 24h of the verdict. The AI then re-checks only the disputed items.
    function dispute(uint256 gigId, uint8 itemIndex, bytes32 reasonHash) external {
        Gig storage g = _gigs[gigId];
        if (msg.sender != g.client && msg.sender != g.worker) revert NotParty();
        if (g.state != State.Verified && g.state != State.Disputed) revert WrongState(g.state);
        if (block.timestamp >= g.verdictAt + DISPUTE_WINDOW) revert TooLate();
        if (itemIndex >= g.itemCount || reasonHash == bytes32(0)) revert InvalidParams();
        g.disputeMask |= uint8(1 << itemIndex);
        _disputeReasons[gigId].push(reasonHash);
        if (g.state == State.Verified) {
            g.state = State.Disputed;
            g.disputedAt = uint64(block.timestamp);
        }
        emit DisputeRaised(gigId, msg.sender, itemIndex, reasonHash);
    }

    /// @notice Final re-check verdict after a dispute. Final for this gig — settles at once.
    function submitFinalVerdict(
        uint256 gigId,
        uint16 scoreBps,
        uint8 passMask,
        bytes32 itemResultsHash,
        bytes calldata signature,
        string calldata report
    ) external nonReentrant {
        Gig storage g = _gigs[gigId];
        if (g.state != State.Disputed) revert WrongState(g.state);
        if (keccak256(bytes(report)) != itemResultsHash) revert BadReport();
        _checkVerdict(g, gigId, scoreBps, passMask, itemResultsHash, true, signature);
        g.scoreBps = scoreBps;
        g.passMask = passMask;
        g.itemResultsHash = itemResultsHash;
        g.verdictAt = uint64(block.timestamp);
        _report[gigId] = report;
        emit VerdictSubmitted(gigId, scoreBps, passMask, itemResultsHash, true, report);
        if (scoreBps == BPS) {
            g.finalized = true;
            _settle(gigId, g); // re-check confirms the job is complete: full payment
        } else {
            _reject(gigId, g); // re-check found it incomplete: nothing paid, gig reopens
        }
    }

    /// @notice Client accepts the verdict early (skips the 24h dispute window) and pays out.
    function approveRelease(uint256 gigId) external nonReentrant {
        Gig storage g = _gigs[gigId];
        if (msg.sender != g.client) revert NotClient();
        if (g.state != State.Verified) revert WrongState(g.state);
        _settle(gigId, g);
    }

    /// @notice Anyone, after the 24h dispute window with no dispute: pay out by score.
    function release(uint256 gigId) external nonReentrant {
        Gig storage g = _gigs[gigId];
        if (g.state != State.Verified) revert WrongState(g.state);
        if (block.timestamp < g.verdictAt + DISPUTE_WINDOW) revert TooEarly();
        _settle(gigId, g);
    }

    /// @notice Anyone. Stops either side stalling forever:
    ///  - Funded/Accepted, no delivery by deadline + 48h          -> refund client
    ///  - Delivered, no verdict within 72h of delivery             -> refund client
    ///  - Verified, no dispute, dispute window + 48h passed        -> release by score
    ///  - Disputed, no final verdict within 48h of the dispute     -> original verdict stands
    function timeoutRelease(uint256 gigId) external nonReentrant {
        Gig storage g = _gigs[gigId];
        State s = g.state;
        if (s == State.Funded || s == State.Accepted) {
            if (block.timestamp <= uint256(g.deadline) + GRACE) revert TooEarly();
            _refund(gigId, g);
        } else if (s == State.Delivered) {
            if (block.timestamp <= uint256(g.deliveredAt) + VERDICT_TIMEOUT) revert TooEarly();
            _refund(gigId, g);
        } else if (s == State.Verified) {
            if (block.timestamp < uint256(g.verdictAt) + DISPUTE_WINDOW + GRACE) revert TooEarly();
            _settle(gigId, g);
        } else if (s == State.Disputed) {
            if (block.timestamp <= uint256(g.disputedAt) + FINAL_VERDICT_TIMEOUT) revert TooEarly();
            _settle(gigId, g);
        } else {
            revert WrongState(s);
        }
    }

    // ------------------------------------------------------------------ internal
    function _checkVerdict(
        Gig storage g,
        uint256 gigId,
        uint16 scoreBps,
        uint8 passMask,
        bytes32 itemResultsHash,
        bool isFinal,
        bytes calldata signature
    ) internal view {
        if (passMask >> g.itemCount != 0) revert InvalidParams();
        if (scoreBps != computeScore(passMask, g.itemCount)) revert ScoreMismatch();
        bytes32 digest = verdictDigest(gigId, g.deliveryHash, scoreBps, passMask, itemResultsHash, isFinal);
        (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, signature);
        if (err != ECDSA.RecoverError.NoError || signer != verifier) revert BadSignature();
    }

    /// @dev Incomplete delivery: no transfer. Clear the delivery and reopen the gig.
    function _reject(uint256 gigId, Gig storage g) internal {
        address worker = g.worker;
        uint256 n = ++_rejections[gigId];
        g.deliveryHash = bytes32(0);
        g.deliveryURI = "";
        g.deliveredAt = 0;
        g.disputeMask = 0;
        g.disputedAt = 0;
        if (_openGig[gigId]) {
            g.worker = address(0); // back to the public: anyone (including this worker) can take it
            g.state = State.Funded;
        } else {
            g.state = State.Accepted; // named worker: redo and resubmit before the deadline
        }
        emit DeliveryRejected(gigId, worker, g.scoreBps, n);
    }

    /// @dev Checks-effects-interactions: state is final before any transfer.
    function _settle(uint256 gigId, Gig storage g) internal {
        uint256 price = g.price;
        uint256 workerAmount = (price * g.scoreBps) / BPS;
        uint256 clientAmount = price - workerAmount;
        if (workerAmount == 0) {
            g.state = State.Refunded;
            emit GigRefunded(gigId, g.client, clientAmount);
        } else {
            g.state = workerAmount == price ? State.Paid : State.PartiallyPaid;
            emit GigPaid(gigId, g.worker, workerAmount, clientAmount, g.scoreBps);
        }
        if (workerAmount > 0) token.safeTransfer(g.worker, workerAmount);
        if (clientAmount > 0) token.safeTransfer(g.client, clientAmount);
    }

    function _refund(uint256 gigId, Gig storage g) internal {
        g.state = State.Refunded;
        emit GigRefunded(gigId, g.client, g.price);
        token.safeTransfer(g.client, g.price);
    }
}
