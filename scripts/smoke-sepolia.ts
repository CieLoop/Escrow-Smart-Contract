import { ethers } from "hardhat";
import * as fs from "node:fs";
import * as path from "node:path";

async function main() {
  const network = await ethers.provider.getNetwork();
  const blockNumber = await ethers.provider.getBlockNumber();
  console.log(`Live Sepolia RPC connected: chainId=${network.chainId.toString()}, latestBlock=${blockNumber}`);

  const signers = await ethers.getSigners();
  if (signers.length > 0) {
    const balance = await ethers.provider.getBalance(signers[0].address);
    console.log(`Deployer account: ${signers[0].address} (balance=${ethers.formatEther(balance)} Sepolia ETH)`);
  } else {
    console.log("No DEPLOYER_PRIVATE_KEY configured in web3/.env (read-only check).");
  }

  const deploymentPath = path.join(__dirname, "..", "deployment.json");
  let sepoliaAddress = (process.env.SEPOLIA_ESCROW_ADDRESS || "").trim();
  if (!sepoliaAddress && fs.existsSync(deploymentPath)) {
    const data = JSON.parse(fs.readFileSync(deploymentPath, "utf8")) as {
      address?: string;
      chainId?: string;
      networks?: Record<string, { address: string }>;
    };
    sepoliaAddress =
      data.networks?.["11155111"]?.address || (data.chainId === "11155111" ? data.address || "" : "");
  }

  if (!sepoliaAddress) {
    console.log("No Sepolia Escrow deployment recorded yet. Fund deployer and run: npm run deploy:sepolia");
    return;
  }

  const code = await ethers.provider.getCode(sepoliaAddress);
  if (!code || code === "0x") {
    throw new Error(`No bytecode found on Sepolia at ${sepoliaAddress}`);
  }

  const escrow = await ethers.getContractAt("Escrow", sepoliaAddress);
  const [arbiter, dealCount] = await Promise.all([escrow.arbiter(), escrow.dealCount()]);
  console.log(`PASS Sepolia contract verified at ${sepoliaAddress}`);
  console.log(`  Arbiter: ${arbiter}`);
  console.log(`  Deal count: ${dealCount.toString()}`);
  console.log(`  Etherscan: https://sepolia.etherscan.io/address/${sepoliaAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
