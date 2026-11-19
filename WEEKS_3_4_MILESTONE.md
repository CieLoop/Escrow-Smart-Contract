# Weeks 3–4 Milestone: Smart Contract Development

## Project

**Trustless P2P Escrow dApp**

## Milestone Scope

This milestone implements and validates the Solidity escrow contract before relying on the web UI. The contract is compiled, unit-tested, deployed to a local Hardhat EVM, and exercised through real terminal transactions.

The project uses **Hardhat with TypeScript and ethers.js** for development and testing. Foundry is not used in this implementation.

## 1. Completed Changes

### 1.1 Solidity contract implementation

Implemented `web3/contracts/Escrow.sol` with:

- Buyer-funded escrow deals.
- Seller address, amount, expiry, and description storage.
- Buyer-controlled payment release.
- Buyer refund after expiry.
- Buyer/seller dispute initiation.
- Arbiter dispute resolution.
- Pull-payment withdrawals.
- Owner-controlled arbiter replacement.
- Custom Solidity errors.
- Indexed events for important state changes.
- OpenZeppelin `Ownable` and `ReentrancyGuard`.

### 1.2 Terminal deployment and transaction workflow

The following Hardhat scripts are available:

| Script | Purpose |
|---|---|
| `scripts/deploy.ts` | Deploys `Escrow`, records the address and chain ID, and writes frontend configuration. |
| `scripts/smoke.ts` | Executes release, refund, and dispute flows against a running local EVM. |

The `smoke.ts` script reports:

- Network chain ID.
- Deployed escrow address.
- Transaction hash for every contract call.
- Gas used by every transaction.
- Final on-chain deal status.

This provides a terminal-first demonstration of the smart contract without removing or bypassing the React frontend.

### 1.3 Gas optimization configuration

The Hardhat compiler is configured with the Solidity optimizer enabled:

```typescript
solidity: {
  version: "0.8.24",
  settings: {
    optimizer: {
      enabled: true,
      runs: 200
    }
  }
}
```

The contract also reduces unnecessary transfer risk by using a pull-payment design. Settlement functions update internal credit balances, while users withdraw separately.

### 1.4 Automated tests

`web3/test/Escrow.ts` covers:

1. Deal creation and release.
2. Pull-payment withdrawal.
3. Invalid amount rejection.
4. Unauthorized buyer and arbiter actions.
5. Dispute creation and arbiter resolution.
6. Expiry-based refund.
7. Prevention of repeated terminal actions.
8. Reentrancy protection using `ReentrancyReceiver`.

## 2. Contract Design

### 2.1 Deal states

The contract uses the following enum:

| Numeric value | State | Meaning |
|---:|---|---|
| `0` | `FUNDED` | The deal is funded and awaiting settlement. |
| `1` | `RELEASED` | The buyer released payment to the seller. |
| `2` | `REFUNDED` | The buyer reclaimed funds after expiry. |
| `3` | `DISPUTED` | A buyer or seller requested arbitration. |
| `4` | `RESOLVED` | The arbiter selected the buyer or seller. |

### 2.2 Main contract functions

| Function | Caller | Result |
|---|---|---|
| `createDeal` | Any buyer | Creates and funds a new deal. |
| `release` | Deal buyer | Credits the seller. |
| `refundAfterExpiry` | Deal buyer | Credits the buyer after expiry. |
| `dispute` | Buyer or seller | Moves a funded deal to `DISPUTED`. |
| `resolveDispute` | Arbiter | Credits either buyer or seller. |
| `withdraw` | Account with credit | Transfers accumulated credit using pull payment. |
| `setArbiter` | Contract owner | Changes the arbiter address. |
| `getDeal` | Anyone | Reads a complete deal record. |
| `dealCount` | Anyone | Reads the number of created deals. |
| `withdrawable` | Anyone | Reads an account's withdrawable credit. |

### 2.3 Important validation rules

- Seller cannot be the zero address.
- Buyer and seller cannot be the same account.
- Deal value must be greater than zero.
- Expiry must be in the future.
- Only the buyer can release or refund.
- Only the buyer or seller can open a dispute.
- Only the configured arbiter can resolve a dispute.
- Terminal actions cannot be repeated.
- Withdrawals reject accounts with no credit.
- Reentrant withdrawal attempts are blocked.

## 3. Local Terminal Demonstration

### 3.1 Requirements

- Node.js 20 or later.
- npm.
- The dependencies installed in `simple-blockchain/web3`.

### 3.2 Compile and unit-test

From PowerShell:

```powershell
cd C:\Users\anvsm\Documents\Sem1-Year4\Current_Topics_Blockchain\dApp2\simple-blockchain\web3
npm install
npm run compile
npm test
```

Expected unit-test result:

```text
6 passing
```

### 3.3 Start the local blockchain

In terminal 1:

```powershell
cd C:\Users\anvsm\Documents\Sem1-Year4\Current_Topics_Blockchain\dApp2\simple-blockchain\web3
npm run node
```

The local network uses:

```text
RPC URL: http://127.0.0.1:8545
Chain ID: 31337
```

The private keys printed by Hardhat are for local testing only.

### 3.4 Deploy and execute transactions

In terminal 2:

```powershell
cd C:\Users\anvsm\Documents\Sem1-Year4\Current_Topics_Blockchain\dApp2\simple-blockchain\web3
npm run deploy:local
npm run smoke:local
```

The smoke test executes three complete flows:

#### Release flow

1. Buyer creates deal 0 with `0.25 ETH`.
2. Buyer calls `release(0)`.
3. Seller calls `withdraw()`.
4. Deal status becomes `RELEASED`.

#### Refund flow

1. Buyer creates deal 1 with `0.10 ETH`.
2. Local EVM time advances beyond expiry.
3. Buyer calls `refundAfterExpiry(1)`.
4. Buyer calls `withdraw()`.
5. Deal status becomes `REFUNDED`.

#### Dispute flow

1. Buyer creates deal 2 with `0.05 ETH`.
2. Seller calls `dispute(2)`.
3. Arbiter calls `resolveDispute(2, true)`.
4. Seller calls `withdraw()`.
5. Deal status becomes `RESOLVED`.

### 3.5 Verified terminal output

The following output was verified against a fresh local deployment:

```text
Network: 31337
Escrow: 0x...
release/createDeal: 0x... (gas 160239)
release/release: 0x... (gas 61655)
release/withdraw: 0x... (gas 32497)
PASS release: deal 0 status=1 amount=0.25 ETH
refund/createDeal: 0x... (gas 143127)
refund/refundAfterExpiry: 0x... (gas 59771)
refund/withdraw: 0x... (gas 32497)
PASS refund: deal 1 status=2 amount=0.1 ETH
dispute/createDeal: 0x... (gas 143139)
dispute/dispute: 0x... (gas 34717)
dispute/resolveDispute: 0x... (gas 62130)
dispute/withdraw: 0x... (gas 32497)
PASS dispute: deal 2 status=4 amount=0.05 ETH
```

Transaction hashes and gas values will differ between deployments. The important evidence is that each transaction is mined successfully and the final on-chain status matches the expected state.

## 4. Frontend Compatibility

The existing React frontend remains in:

```text
web3/frontend/
```

The frontend continues to support:

- MetaMask wallet connection.
- Local Hardhat network and Sepolia network selection.
- Deal creation.
- Deal listing and on-chain reads.
- Release, dispute, and expiry refund actions.
- Pull-payment withdrawal.
- Prompting, pending, confirmed, and failed transaction states.

The deployment script writes the local address to `frontend/.env`:

```text
VITE_ESCROW_ADDRESS=0x...
VITE_CHAIN_ID=31337
```

The frontend build was verified with:

```powershell
npm run frontend:build
```

## 5. Security and Reliability Considerations

- Solidity `^0.8.x` checked arithmetic is used.
- `Ownable` restricts arbiter administration.
- `ReentrancyGuard` protects settlement withdrawals.
- State changes occur before the external ETH transfer.
- Pull payments prevent settlement functions from directly calling buyer or seller wallets.
- Custom errors reduce revert-data cost compared with long revert strings.
- Events make deal creation and state changes observable.
- No arbitrary external calls or delegatecalls are used.
- Local Hardhat private keys must never be used on mainnet or real-value networks.
- The arbiter remains a trust boundary because the contract cannot verify physical delivery.

## 6. Validation Checklist

- [x] Solidity contract compiles.
- [x] Optimizer enabled with `runs: 200`.
- [x] Unit tests pass.
- [x] Local Hardhat node starts on chain `31337`.
- [x] Contract deploys successfully.
- [x] Release transaction flow succeeds.
- [x] Refund-after-expiry transaction flow succeeds.
- [x] Dispute and arbiter-resolution flow succeeds.
- [x] Pull-payment withdrawals succeed.
- [x] Reentrancy test passes.
- [x] Frontend build succeeds.
- [x] UI remains available and was not removed.

## 7. Files Added or Updated for This Milestone

| File | Role |
|---|---|
| `web3/contracts/Escrow.sol` | Solidity escrow implementation. |
| `web3/contracts/ReentrancyReceiver.sol` | Reentrancy test helper. |
| `web3/test/Escrow.ts` | Hardhat unit tests. |
| `web3/scripts/deploy.ts` | Local and Sepolia deployment. |
| `web3/scripts/smoke.ts` | Terminal transaction demonstration with hashes, gas, and states. |
| `web3/hardhat.config.ts` | Solidity compiler and optimizer configuration. |
| `web3/package.json` | Compile, test, deploy, smoke, and frontend commands. |
| `web3/frontend/src/App.tsx` | Existing user interface and wallet transaction flow. |
| `web3/frontend/src/contract.ts` | Frontend contract ABI and address configuration. |
| `web3/README.md` | Setup and terminal demonstration documentation. |

## 8. Remaining Work

The following improvements are suitable for a later cleanup or production-hardening milestone:

- Generate the frontend ABI from the compiled contract instead of maintaining a manual ABI copy.
- Add gas-report regression thresholds for important contract functions.
- Add pagination or event indexing for large deal histories.
- Consider storing a compact order-reference hash instead of arbitrary strings.
- Add CI for compile, unit tests, frontend build, and local smoke validation.
- Move the reentrancy helper into a dedicated test-support directory.
- Keep the legacy Java/Spring simulation documented separately from the canonical web3 implementation.

## 9. Milestone Outcome

The Weeks 3–4 objective is complete: the Solidity contract is implemented, optimized for compilation, covered by Hardhat tests, deployable to a local EVM, and demonstrably executable through terminal transactions. The React UI remains intact and can be used after the contract has been verified from the command line.
