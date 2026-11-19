import { ethers } from "hardhat";
import * as fs from "node:fs";
import * as path from "node:path";

async function reportTransaction(
  label: string,
  transaction: { hash: string; wait: () => Promise<{ gasUsed: bigint } | null> }
) {
  const receipt = await transaction.wait();
  if (!receipt) {
    throw new Error(`Transaction ${label} did not return a receipt`);
  }
  console.log(`${label}: ${transaction.hash} (gas ${receipt.gasUsed.toString()})`);
}

async function main() {
  const deploymentPath = path.join(__dirname, "..", "deployment.json");
  if (!fs.existsSync(deploymentPath)) {
    throw new Error("deployment.json not found. Run npm run deploy:local first.");
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8")) as {
    address: string;
    chainId: string;
  };
  const network = await ethers.provider.getNetwork();
  if (network.chainId.toString() !== deployment.chainId) {
    throw new Error(`Wrong network: expected chain ${deployment.chainId}, got ${network.chainId}`);
  }

  const [owner, buyer, seller] = await ethers.getSigners();
  const escrow = await ethers.getContractAt("Escrow", deployment.address);
  const now = BigInt((await ethers.provider.getBlock("latest"))!.timestamp);
  console.log(`Network: ${network.chainId.toString()}`);
  console.log(`Escrow: ${deployment.address}`);

  const releaseTx = await escrow.connect(buyer).createDeal(
    seller.address,
    now + 3600n,
    "smoke-release",
    { value: ethers.parseEther("0.25") }
  );
  await reportTransaction("release/createDeal", releaseTx);
  const release = await escrow.connect(buyer).release(0);
  await reportTransaction("release/release", release);
  const releaseWithdraw = await escrow.connect(seller).withdraw();
  await reportTransaction("release/withdraw", releaseWithdraw);
  const releasedDeal = await escrow.getDeal(0);
  console.log(`PASS release: deal 0 status=${releasedDeal.status} amount=${ethers.formatEther(releasedDeal.amount)} ETH`);

  const refundTx = await escrow.connect(buyer).createDeal(
    seller.address,
    now + 60n,
    "smoke-refund",
    { value: ethers.parseEther("0.10") }
  );
  await reportTransaction("refund/createDeal", refundTx);
  await ethers.provider.send("evm_increaseTime", [61]);
  await ethers.provider.send("evm_mine", []);
  const refund = await escrow.connect(buyer).refundAfterExpiry(1);
  await reportTransaction("refund/refundAfterExpiry", refund);
  const refundWithdraw = await escrow.connect(buyer).withdraw();
  await reportTransaction("refund/withdraw", refundWithdraw);
  const refundedDeal = await escrow.getDeal(1);
  console.log(`PASS refund: deal 1 status=${refundedDeal.status} amount=${ethers.formatEther(refundedDeal.amount)} ETH`);

  const disputeTx = await escrow.connect(buyer).createDeal(
    seller.address,
    now + 3600n,
    "smoke-dispute",
    { value: ethers.parseEther("0.05") }
  );
  await reportTransaction("dispute/createDeal", disputeTx);
  const dispute = await escrow.connect(seller).dispute(2);
  await reportTransaction("dispute/dispute", dispute);
  const resolve = await escrow.connect(owner).resolveDispute(2, true);
  await reportTransaction("dispute/resolveDispute", resolve);
  const disputeWithdraw = await escrow.connect(seller).withdraw();
  await reportTransaction("dispute/withdraw", disputeWithdraw);
  const resolvedDeal = await escrow.getDeal(2);
  console.log(`PASS dispute: deal 2 status=${resolvedDeal.status} amount=${ethers.formatEther(resolvedDeal.amount)} ETH`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
