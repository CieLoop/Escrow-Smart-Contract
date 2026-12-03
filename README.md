# Trustless Escrow dApp

A **peer-to-peer ETH escrow dApp** built with Solidity, Hardhat, React, TypeScript, and `viem`: a buyer locks funds in an on-chain escrow contract, releases them after delivery, or invokes a time-locked refund. Either party can open a dispute and the configured arbiter can resolve it, with all settlements paid out via a reentrancy-safe pull-payment withdrawal pattern.

## Structure

```text
.
├── contracts/Escrow.sol             # Solidity contract with NatSpec and custom errors
├── contracts/test/                  # Reentrancy test helper contract
├── scripts/deploy.ts                # Hardhat local/Sepolia deployment
├── scripts/smoke.ts                 # End-to-end local EVM transaction smoke test
├── test/Escrow.ts                   # Hardhat unit tests (release, refund, dispute, reentrancy)
├── frontend/src/App.tsx             # React UI, MetaMask wallet, viem reads/writes, tx states
├── frontend/src/contract.ts         # Typed ABI, custom errors, VITE_ESCROW_ADDRESS
├── frontend/src/styles.css          # Responsive dark UI
└── hardhat.config.ts
```

## Local setup

Requirements: Node.js 20+ and MetaMask.

```powershell
npm install
npx hardhat compile
npm test
```

In terminal 1, start a local EVM:

```powershell
npx hardhat node
```

In terminal 2, deploy:

```powershell
npm run deploy:local
```

`npm run deploy:local` writes the deployed address to `frontend/.env` automatically. If you deploy manually, copy the address to `frontend/.env`:

```text
VITE_ESCROW_ADDRESS=0x...
VITE_CHAIN_ID=31337
```

Then:

```powershell
cd frontend
npm install
npm run dev
```

Add the Hardhat network to MetaMask (`http://127.0.0.1:8545`, chain ID `31337`) and import a test account printed by Hardhat. Never use those private keys outside a local test network.

If MetaMask is connected to a different chain, or if the configured address has no contract bytecode on the selected chain, the frontend will stop before sending and report that the contract must be deployed for that network.

### Automated local funding smoke test

With the Hardhat node still running, execute this from the repository root in a second terminal:

```powershell
npm run deploy:local
npm run smoke:local
```

The smoke test sends real transactions to the local EVM and verifies three complete flows:

1. **Release:** buyer funds deal 0 with `0.25 ETH`, releases it, and the seller withdraws.
2. **Refund:** buyer funds deal 1 with `0.10 ETH`, the test advances local time past expiry, refunds it, and the buyer withdraws.
3. **Dispute:** buyer funds deal 2 with `0.05 ETH`, seller opens a dispute, the owner/arbiter resolves it for the seller, and the seller withdraws.

Expected output:

```text
Network: 31337
Escrow: 0x...
release/createDeal: 0x... (gas ...)
release/release: 0x... (gas ...)
release/withdraw: 0x... (gas ...)
PASS release: deal 0 status=1 amount=0.25 ETH
...
PASS refund: deal 1 status=2 amount=0.10 ETH
...
PASS dispute: deal 2 status=4 amount=0.05 ETH
```

The transaction lines expose the real local-EVM hashes and gas used for each contract call. Status values are the Solidity enum values: `1 = RELEASED`, `2 = REFUNDED`, and `4 = RESOLVED`.

The local node resets when it is restarted, so deal IDs and balances are only for that node session.

### Manual terminal transaction test

The smoke test above runs the flows automatically. To call the contract one transaction at a time, keep the Hardhat node running and open a second PowerShell terminal:

```powershell
npm run deploy:local
npx hardhat console --network localhost
```

Inside the Hardhat console, load the local accounts and deployed contract:

```javascript
const [owner, buyer, seller] = await ethers.getSigners()
const deployment = require("./deployment.json")
const escrow = await ethers.getContractAt("Escrow", deployment.address)
```

#### Create and inspect a deal

```javascript
const now = BigInt((await ethers.provider.getBlock("latest")).timestamp)
const tx = await escrow.connect(buyer).createDeal(
  seller.address,
  now + 3600n,
  "manual-terminal-test",
  { value: ethers.parseEther("0.10") }
)
const receipt = await tx.wait()
console.log(tx.hash, receipt.gasUsed.toString())
console.log(await escrow.getDeal(0))
```

#### Release and withdraw

```javascript
const releaseTx = await escrow.connect(buyer).release(0)
console.log(releaseTx.hash, (await releaseTx.wait()).gasUsed.toString())
console.log((await escrow.withdrawable(seller.address)).toString())

const withdrawTx = await escrow.connect(seller).withdraw()
console.log(withdrawTx.hash, (await withdrawTx.wait()).gasUsed.toString())
console.log(await escrow.getDeal(0))
```

#### Refund after expiry

```javascript
const refundTx = await escrow.connect(buyer).createDeal(
  seller.address,
  now + 60n,
  "manual-refund-test",
  { value: ethers.parseEther("0.05") }
)
await refundTx.wait()
await ethers.provider.send("evm_increaseTime", [61])
await ethers.provider.send("evm_mine", [])

const refund = await escrow.connect(buyer).refundAfterExpiry(1)
console.log(refund.hash, (await refund.wait()).gasUsed.toString())
console.log(await escrow.getDeal(1))
```

#### Dispute and arbiter resolution

```javascript
const disputeTx = await escrow.connect(buyer).createDeal(
  seller.address,
  now + 3600n,
  "manual-dispute-test",
  { value: ethers.parseEther("0.05") }
)
await disputeTx.wait()
await (await escrow.connect(seller).dispute(2)).wait()

const resolve = await escrow.connect(owner).resolveDispute(2, true)
console.log(resolve.hash, (await resolve.wait()).gasUsed.toString())
console.log(await escrow.getDeal(2))
```

Expected final status values are:

```text
1 = RELEASED
2 = REFUNDED
4 = RESOLVED
```

Each transaction prints its hash and gas used. Exit the console with `Ctrl+C`, then stop the local node with `Ctrl+C` in the first terminal.

### Manual frontend funding test

1. Start the node, deploy the contract, and run `npm run frontend:dev`.
2. Open the Vite URL, usually `http://localhost:5173`.
3. In MetaMask, select **Localhost 8545**, chain ID `31337`, and import accounts `#0` (Arbiter/Owner), `#1` (Buyer), and `#2` (Seller) from the Hardhat node output.
4. Connect Account `#1` as the buyer and use Account `#2` as the seller.
5. Enter the seller address, an amount such as `0.1`, an expiry such as `1` hour, and an optional order reference.
6. Click **Fund escrow** and approve the contract transaction in MetaMask. Confirm that the transaction state changes from `Prompting Signature` to `Pending on-chain` and then `Confirmed`.
7. The new deal appears under **Deals**. As the buyer, click **Release** (or **Dispute**, then switch to Account `#0` as the **Arbiter** to resolve it); switch MetaMask to the credited party's account, confirm the live **Withdrawable balance**, and click **Withdraw credit**.

Every funding is a contract call to `createDeal`, not a plain ETH transfer. If MetaMask shows a plain transfer or the UI reports `UnrecognizedContract`, check that the selected chain is `31337`, the address in `frontend/.env` matches the latest deployment, and Vite was restarted after deployment.

### Useful transaction checks

Use the local node's JSON-RPC endpoint to inspect the configured contract:

```powershell
$body = @{ jsonrpc = "2.0"; id = 1; method = "eth_getCode"; params = @((Get-Content frontend\.env | Select-String "VITE_ESCROW_ADDRESS").ToString().Split("=")[1], "latest") } | ConvertTo-Json -Compress
Invoke-RestMethod -Uri "http://127.0.0.1:8545" -Method Post -ContentType "application/json" -Body $body
```

The response must contain bytecode other than `0x`. A response of `0x` means the frontend is pointed at an address where no contract is deployed.

## Sepolia deployment

Copy `.env.example` to `.env`, set a Sepolia RPC URL and a testnet-only deployer key funded with Sepolia ETH, then run:

```powershell
npm run deploy:sepolia
```

Set `VITE_ESCROW_ADDRESS` to the resulting address before building the frontend. The deployer is both owner and arbiter for demonstration; production governance should use a multisig or a dedicated dispute service.

## Security design

- Solidity `^0.8.20` checked arithmetic, OpenZeppelin `Ownable`, and `ReentrancyGuard`.
- Custom errors and indexed events make failures and off-chain indexing explicit.
- State changes occur before value transfer; settlement uses a pull-payment `withdraw`.
- Only the buyer releases/refunds, only parties dispute, and only the arbiter resolves.
- No arbitrary external calls, delegatecalls, upgrade proxy, or hidden fee path is present.
- The contract does not claim physical delivery is true; dispute arbitration remains an explicit trust boundary.
