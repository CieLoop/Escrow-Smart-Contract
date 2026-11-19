# Weeks 1–2 Milestone: Ideation & Architecture

## Project Title

**Trustless P2P Escrow dApp**

## 1. Project Proposal

### 1.1 Background

Online peer-to-peer transactions require both parties to trust each other. A buyer may pay before receiving the goods or service, while a seller may deliver before receiving payment. This creates risks such as non-payment, delayed refunds, disputes, and dependence on a centralized intermediary.

This project proposes a decentralized escrow application that uses a smart contract to hold the buyer's ETH until the transaction is completed. The buyer can release the payment to the seller, request a refund after the agreed expiry time, or initiate a dispute. This application is a solution to disputed transactions.

### 1.2 Problem

Traditional escrow services usually depend on a centralized company or database to hold funds and enforce transaction rules. Users must trust that intermediary to operate correctly, remain available, and resolve disputes fairly.

The proposed dApp addresses this problem by storing escrow rules and transaction states on an EVM-compatible blockchain. Smart-contract execution provides transparent and tamper-resistant settlement logic.

### 1.3 Aim

To develop a decentralized P2P escrow dApp that enables secure, transparent, and verifiable settlement between buyers and sellers.

### 1.4 Objectives

- Allow a buyer to create and fund an escrow transaction.
- Record the buyer, seller, amount, expiry time, and transaction description on-chain.
- Allow the buyer to release payment to the seller.
- Allow the buyer to reclaim funds after the escrow expiry time.
- Allow either party to open a dispute.
- Allow an authorized arbiter to resolve a dispute.
- Provide a web interface for connecting a wallet and viewing transaction status.
- Use a pull-payment withdrawal pattern to reduce settlement risks.

### 1.5 Main Features

| Feature | Description |
|---|---|
| Wallet connection | Users connect using MetaMask or another EVM-compatible wallet. |
| Create escrow | A buyer specifies the seller address, ETH amount, expiry, and order reference. |
| On-chain deal record | The smart contract stores the transaction details and current status. |
| Release payment | The buyer releases the funds to the seller after delivery. |
| Refund after expiry | The buyer can reclaim the funds after the agreed deadline. |
| Dispute handling | Either the buyer or seller can mark a funded deal as disputed. |
| Arbiter resolution | The arbiter awards the funds to either the buyer or seller. |
| Withdrawal | Users withdraw credited funds from the contract. |
| Transaction tracking | The frontend displays signing, pending, confirmed, and failed states. |

## 2. Use-Case Justification Analysis

### 2.1 Why This Is a Suitable Blockchain Use Case

Escrow is suitable for blockchain because:

1. **Funds require controlled custody.** The smart contract can hold ETH until a valid settlement action occurs.
2. **Rules should be transparent.** Anyone can inspect the contract logic and transaction history.
3. **Multiple parties require coordination.** The buyer, seller, and arbiter can interact without relying on one private database.
4. **Transactions should be tamper-resistant.** Once recorded on-chain, deal states and settlement events cannot be silently changed.
5. **Conditional payments are programmable.** Release, refund, dispute, and expiry rules can be enforced automatically.

### 2.2 Comparison with a Centralized Escrow Service

| Aspect | Centralized escrow service | Proposed escrow dApp |
|---|---|---|
| Fund custody | Controlled by a company | Controlled by a smart contract |
| Rule visibility | Internal or partially disclosed | Publicly verifiable contract logic |
| Transaction records | Stored in a private database | Recorded on the blockchain |
| Payment execution | Depends on the service provider | Executed by contract rules |
| Dispute process | Controlled by the provider | Assigned to a defined arbiter |
| Main limitation | Requires trust in the intermediary | Requires trust in contract code, wallet, network, and arbiter |

### 2.3 Primary Use Cases

#### Use Case 1: Create and Fund Escrow

- **Actor:** Buyer
- **Precondition:** The buyer has a connected wallet and sufficient ETH.
- **Main flow:**
  1. The buyer enters the seller address, payment amount, expiry time, and order reference.
  2. The buyer approves the transaction in MetaMask.
  3. The smart contract validates the input.
  4. The contract stores the deal as `FUNDED`.
  5. The frontend displays the confirmed transaction.
- **Result:** The funds are held by the escrow contract.

#### Use Case 2: Release Payment

- **Actor:** Buyer
- **Precondition:** The deal is funded and the buyer is satisfied with delivery.
- **Main flow:**
  1. The buyer selects the release action.
  2. The contract verifies that the caller is the buyer.
  3. The deal status changes to `RELEASED`.
  4. The seller receives withdrawable credit.
  5. The seller withdraws the credit.

#### Use Case 3: Refund after Expiry

- **Actor:** Buyer
- **Precondition:** The expiry time has passed and the deal has not been settled.
- **Main flow:**
  1. The buyer selects the refund action.
  2. The contract verifies the buyer and expiry time.
  3. The deal status changes to `REFUNDED`.
  4. The buyer receives withdrawable credit.
  5. The buyer withdraws the credit.

#### Use Case 4: Open and Resolve a Dispute

- **Actors:** Buyer, seller, and arbiter
- **Precondition:** The deal is funded.
- **Main flow:**
  1. Either party marks the deal as disputed.
  2. The contract changes the status to `DISPUTED`.
  3. The arbiter reviews the dispute.
  4. The arbiter awards the funds to the buyer or seller.
  5. The selected party withdraws the resulting credit.

### 2.4 Assumptions and Limitations

- Users are responsible for entering the correct wallet addresses.
- The arbiter is trusted to resolve disputes fairly.
- The contract cannot verify whether physical goods or services were actually delivered.
- Users must pay blockchain transaction fees.
- Local Hardhat accounts and private keys are for testing only.
- The prototype is not intended for real-value production transactions.

## 3. System Architecture

### 3.1 Architecture Diagram
 *Provided image*

### 3.2 Component Responsibilities

| Component | Responsibility |
|---|---|
| React frontend | Provides forms, deal lists, action buttons, and transaction status messages. |
| MetaMask | Manages user accounts, signs transactions, and displays transaction approval prompts. |
| Viem | Reads contract data and sends signed contract transactions. |
| RPC endpoint | Connects the frontend to the selected blockchain network. |
| Escrow contract | Validates users and state transitions, holds ETH, and records settlement results. |
| Blockchain | Provides persistent, verifiable storage for contract state and events. |
| Arbiter account | Resolves deals that have entered the disputed state. |

### 3.3 Smart-Contract State Flow
*provided image*


## 4. Presentation

1. The problem with trust and payment in P2P transactions.
2. Why blockchain and smart contracts are appropriate for escrow.
3. The roles of the buyer, seller, and arbiter.
4. The architecture and data flow from MetaMask to the smart contract.
5. The main state transitions: funded, released, refunded, disputed, and resolved.
6. The implementation planned for the next milestone.

