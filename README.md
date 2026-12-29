# Trustless P2P Escrow dApp

A non-custodial **peer-to-peer ETH escrow dApp** built with Solidity (`Escrow.sol`), Hardhat, OpenZeppelin v5 (`Ownable`, `ReentrancyGuard`), React 18, TypeScript, and `viem` v2.

A buyer locks ETH in the smart contract, releases payment after delivery, or reclaims funds after the expiry window. Either party can open a dispute, and the configured arbiter resolves it. All payouts use the pull-payment `withdraw()` pattern to mitigate reentrancy and receiver-fallback DoS risks.

## Live Ethereum Sepolia Deployment

- **Network:** Ethereum Sepolia (`Chain ID 11155111`)
- **Contract Address:** `0x9F837207A12f769b2c14F26dd6C06E8f4D52BF2b`
- **Etherscan:** https://sepolia.etherscan.io/address/0x9F837207A12f769b2c14F26dd6C06E8f4D52BF2b

## Quick Test on Live Sepolia (MetaMask — Zero Backend Setup)

The frontend is pre-configured with the live Sepolia contract address and resilient public Sepolia RPC fallbacks (`ethereum-sepolia-rpc.publicnode.com`, `sepolia.drpc.org`, plus MetaMask). Anyone can test live with MetaMask right away:

```bash
git clone https://github.com/CieLoop/Escrow-Smart-Contract.git
cd Escrow-Smart-Contract/frontend
npm install
npm run dev
```

1. Open `http://localhost:5173` in a browser with MetaMask installed.
2. Click **Connect wallet**, then click **Sepolia** in the top-right header (uses EIP-3326 / EIP-3085 to switch or add Sepolia automatically).
3. Ensure your MetaMask Sepolia account holds a small amount of free Sepolia testnet ETH.
4. Create a deal (e.g., `0.001 ETH`, `1` hour expiry), watch the live transaction status (`Prompting Signature` → `Pending on-chain` → `Confirmed`) with clickable **View on Etherscan** links, then test **Release**, **Dispute**, **Refund after expiry**, and **Withdraw credit**.

## Repository Structure

```text
Escrow-Smart-Contract/
├── contracts/
│   ├── Escrow.sol                        # Solidity ^0.8.20 P2P escrow contract
│   └── test/ReentrancyReceiver.sol       # Adversarial reentrancy test helper
├── scripts/
│   ├── deploy.ts                         # Multi-network Hardhat/Sepolia deployment
│   ├── smoke.ts                          # Local EVM 3-flow smoke test
│   └── smoke-sepolia.ts                  # Live Sepolia RPC & contract verification
├── test/Escrow.ts                        # 11 Hardhat unit & security tests
├── frontend/
│   ├── src/App.tsx                       # Wallet, network switcher, tx lifecycle UI
│   ├── src/contract.ts                   # Typed viem ABI & per-network addresses
│   ├── src/styles.css                    # Responsive dark UI
│   └── .env.example                      # Optional frontend overrides
├── Architecture_diagram.png              # System architecture diagram
├── SmartContract_state_flow_diagram.png  # Deal state transition diagram
├── hardhat.config.ts
└── .env.example
```

## Local Hardhat Testing (Chain ID `31337`)

Requirements: Node.js 20+ and MetaMask.

### 1. Install, compile, and run unit tests

```bash
npm install
npm run compile
npm test
```

All 11 tests in `test/Escrow.ts` cover deal creation/release/pull withdrawal, input/role validation (`InvalidAddress`, `CannotSelfDeal`, `InvalidAmount`, `InvalidExpiry`, `DealNotFound`, `NotBuyer`, `NotArbiter`, `NoCredit`), disputes & arbiter resolution, owner-only `setArbiter`, time-locked expiry refunds, terminal-state replay prevention, and reentrancy attack neutralization.

### 2. Start local Hardhat EVM & deploy

Terminal 1:
```bash
npm run node
```

Terminal 2:
```bash
npm run deploy:local
npm run smoke:local
```

`npm run deploy:local` deploys `Escrow.sol` on `http://127.0.0.1:8545` (Chain ID `31337`) and automatically writes `VITE_LOCAL_ESCROW_ADDRESS` into `frontend/.env` without overwriting your Sepolia address. `npm run smoke:local` exercises full release, expiry-refund, and dispute flows on the local node.

### 3. Run the frontend locally

Terminal 3:
```bash
npm run frontend:dev
```

In MetaMask, click **Localhost** in the top-right header (or add `http://127.0.0.1:8545`, Chain ID `31337`), import two or three test accounts printed by `npm run node` (Account #0 is Owner/Arbiter; use #1 as Buyer and #2 as Seller), and interact with the UI. Never use Hardhat test keys on real networks.

## Deploying Your Own Instance to Sepolia

1. Copy `.env.example` to `.env` (gitignored) and set `DEPLOYER_PRIVATE_KEY` to a **testnet-only** wallet funded with ~0.01 Sepolia ETH:
   ```text
   SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
   DEPLOYER_PRIVATE_KEY=0x...
   ETHERSCAN_API_KEY=optional
   ```
2. Verify live RPC & balance, then deploy:
   ```bash
   npm run smoke:sepolia
   npm run deploy:sepolia
   npm run smoke:sepolia
   ```
   `deploy:sepolia` automatically updates `VITE_SEPOLIA_ESCROW_ADDRESS` in `frontend/.env` and prints the Sepolia Etherscan address and `npx hardhat verify` command.

## Security Design

- Solidity `^0.8.20` (compiled `0.8.24`, optimizer `runs: 200`) with native checked arithmetic.
- OpenZeppelin v5 `Ownable` and `ReentrancyGuard`.
- Pull-payment `withdraw()` obeying Checks-Effects-Interactions (CEI) before low-level ETH `.call`.
- On-chain role enforcement (`NotBuyer`, `onlyArbiter`, buyer/seller dispute check, `onlyOwner` on `setArbiter`) plus 11 custom errors and 7 indexed events.
- Frontend three-layer protection: client validation, pre-flight `simulateContract()` revert decoding, `getBytecode()` safety check, and wallet rejection / reverted-receipt handling.
