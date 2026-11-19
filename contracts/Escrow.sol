// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title Escrow
 * @notice A non-custodial ETH escrow registry for buyer/seller transactions.
 * @dev Each escrow is independent. Funds are held by this contract until the
 *      buyer releases them, the arbiter resolves a dispute, or the expiry
 *      window permits the buyer to reclaim them.
 */
contract Escrow is Ownable, ReentrancyGuard {
    enum Status {
        FUNDED,
        RELEASED,
        REFUNDED,
        DISPUTED,
        RESOLVED
    }

    struct Deal {
        address payable buyer;
        address payable seller;
        uint256 amount;
        uint64 expiry;
        Status status;
        string description;
    }

    uint256 private _nextDealId;
    address public arbiter;
    mapping(uint256 dealId => Deal deal) private _deals;
    mapping(address account => uint256 credit) private _withdrawable;

    error InvalidAddress();
    error InvalidAmount();
    error InvalidExpiry();
    error DealNotFound();
    error NotBuyer();
    error NotArbiter();
    error InvalidStatus();
    error ExpiryNotReached();
    error TransferFailed();
    error NoCredit();
    error CannotSelfDeal();

    event DealCreated(
        uint256 indexed dealId,
        address indexed buyer,
        address indexed seller,
        uint256 amount,
        uint256 expiry,
        string description
    );
    event DealDisputed(uint256 indexed dealId, address indexed initiatedBy);
    event DealReleased(uint256 indexed dealId, uint256 amount);
    event DealRefunded(uint256 indexed dealId, uint256 amount);
    event DealResolved(uint256 indexed dealId, bool sellerPaid, uint256 amount);
    event CreditWithdrawn(address indexed account, uint256 amount);
    event ArbiterUpdated(address indexed previousArbiter, address indexed newArbiter);

    modifier dealExists(uint256 dealId) {
        if (dealId >= _nextDealId) revert DealNotFound();
        _;
    }

    modifier onlyArbiter() {
        if (msg.sender != arbiter) revert NotArbiter();
        _;
    }

    constructor(address initialOwner, address initialArbiter) Ownable(initialOwner) {
        if (initialArbiter == address(0)) revert InvalidAddress();
        arbiter = initialArbiter;
    }

    /**
     * @notice Creates and funds a new escrow deal.
     * @param seller The address that will receive payment after release.
     * @param expiry Unix timestamp after which the buyer may request a refund.
     * @param description Human-readable off-chain or IPFS reference.
     * @return dealId The new deal identifier.
     */
    function createDeal(
        address payable seller,
        uint64 expiry,
        string calldata description
    ) external payable returns (uint256 dealId) {
        if (seller == address(0)) revert InvalidAddress();
        if (seller == msg.sender) revert CannotSelfDeal();
        if (msg.value == 0) revert InvalidAmount();
        if (expiry <= block.timestamp) revert InvalidExpiry();

        dealId = _nextDealId++;
        _deals[dealId] = Deal({
            buyer: payable(msg.sender),
            seller: seller,
            amount: msg.value,
            expiry: expiry,
            status: Status.FUNDED,
            description: description
        });
        emit DealCreated(dealId, payable(msg.sender), seller, msg.value, expiry, description);
    }

    /**
     * @notice Releases the escrowed amount to the seller.
     * @param dealId The deal to release.
     */
    function release(uint256 dealId) external nonReentrant dealExists(dealId) {
        Deal storage deal = _deals[dealId];
        if (msg.sender != deal.buyer) revert NotBuyer();
        if (deal.status != Status.FUNDED && deal.status != Status.DISPUTED) revert InvalidStatus();

        deal.status = Status.RELEASED;
        _credit(deal.seller, deal.amount);
        emit DealReleased(dealId, deal.amount);
    }

    /**
     * @notice Opens a dispute while the deal is still funded.
     * @dev Either party can request arbitration; only the configured arbiter
     *      can resolve the resulting dispute.
     * @param dealId The deal to dispute.
     */
    function dispute(uint256 dealId) external dealExists(dealId) {
        Deal storage deal = _deals[dealId];
        if (msg.sender != deal.buyer && msg.sender != deal.seller) revert InvalidAddress();
        if (deal.status != Status.FUNDED) revert InvalidStatus();
        deal.status = Status.DISPUTED;
        emit DealDisputed(dealId, msg.sender);
    }

    /**
     * @notice Refunds the buyer after the agreed expiry.
     * @param dealId The expired deal.
     */
    function refundAfterExpiry(uint256 dealId) external nonReentrant dealExists(dealId) {
        Deal storage deal = _deals[dealId];
        if (msg.sender != deal.buyer) revert NotBuyer();
        if (deal.status != Status.FUNDED && deal.status != Status.DISPUTED) revert InvalidStatus();
        if (block.timestamp < deal.expiry) revert ExpiryNotReached();

        deal.status = Status.REFUNDED;
        _credit(deal.buyer, deal.amount);
        emit DealRefunded(dealId, deal.amount);
    }

    /**
     * @notice Resolves a dispute in favor of either party.
     * @param dealId The disputed deal.
     * @param sellerPaid True to pay the seller, false to refund the buyer.
     */
    function resolveDispute(uint256 dealId, bool sellerPaid)
        external
        onlyArbiter
        nonReentrant
        dealExists(dealId)
    {
        Deal storage deal = _deals[dealId];
        if (deal.status != Status.DISPUTED) revert InvalidStatus();
        deal.status = Status.RESOLVED;
        _credit(sellerPaid ? deal.seller : deal.buyer, deal.amount);
        emit DealResolved(dealId, sellerPaid, deal.amount);
    }

    /**
     * @notice Withdraws accumulated credit using the pull-payment pattern.
     * @dev Effects are committed before the external call and reentrancy is guarded.
     */
    function withdraw() external nonReentrant {
        uint256 amount = _withdrawable[msg.sender];
        if (amount == 0) revert NoCredit();
        _withdrawable[msg.sender] = 0;
        (bool success,) = payable(msg.sender).call{value: amount}("");
        if (!success) {
            _withdrawable[msg.sender] = amount;
            revert TransferFailed();
        }
        emit CreditWithdrawn(msg.sender, amount);
    }

    /**
     * @notice Changes the dispute arbiter.
     * @param newArbiter The new non-zero arbiter address.
     */
    function setArbiter(address newArbiter) external onlyOwner {
        if (newArbiter == address(0)) revert InvalidAddress();
        emit ArbiterUpdated(arbiter, newArbiter);
        arbiter = newArbiter;
    }

    /**
     * @notice Returns a complete deal record.
     * @param dealId The deal identifier.
     */
    function getDeal(uint256 dealId) external view dealExists(dealId) returns (Deal memory) {
        return _deals[dealId];
    }

    /// @notice Returns the number of deals created.
    function dealCount() external view returns (uint256) {
        return _nextDealId;
    }

    /// @notice Returns an account's pull-payment balance.
    function withdrawable(address account) external view returns (uint256) {
        return _withdrawable[account];
    }

    function _credit(address account, uint256 amount) internal {
        _withdrawable[account] += amount;
    }
}
