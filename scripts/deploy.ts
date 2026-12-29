import { ethers } from "hardhat";
import * as fs from "node:fs";
import * as path from "node:path";

type NetworkRecord = {
  address: string;
  chainId: string;
  deployedBy: string;
  txHash?: string;
  blockNumber?: number;
  gasUsed?: string;
  etherscan?: string;
  deployedAt: string;
};

type DeploymentFile = {
  address: string;
  chainId: string;
  deployedBy: string;
  txHash?: string;
  blockNumber?: number;
  gasUsed?: string;
  networks: Record<string, NetworkRecord>;
};

function parseEnv(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const result: Record<string, string> = {};
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) result[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return result;
}

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error(
      "No deployer signer configured. Set a funded testnet DEPLOYER_PRIVATE_KEY in web3/.env first."
    );
  }

  const network = await ethers.provider.getNetwork();
  const chainId = network.chainId.toString();
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Deploying Escrow on chain ${chainId} from ${deployer.address} (balance ${ethers.formatEther(balance)} ETH)...`);

  if (chainId === "11155111" && balance === 0n) {
    throw new Error(
      `Deployer ${deployer.address} has 0 Sepolia ETH. Fund it from a Sepolia faucet before running deploy:sepolia.`
    );
  }

  const Escrow = await ethers.getContractFactory("Escrow");
  const escrow = await Escrow.deploy(deployer.address, deployer.address);
  const deployTx = escrow.deploymentTransaction();
  await escrow.waitForDeployment();
  const receipt = deployTx ? await deployTx.wait() : null;
  const address = await escrow.getAddress();

  const record: NetworkRecord = {
    address,
    chainId,
    deployedBy: deployer.address,
    txHash: deployTx?.hash,
    blockNumber: receipt?.blockNumber,
    gasUsed: receipt?.gasUsed.toString(),
    ...(chainId === "11155111" ? { etherscan: `https://sepolia.etherscan.io/address/${address}` } : {}),
    deployedAt: new Date().toISOString()
  };

  const deploymentPath = path.join(__dirname, "..", "deployment.json");
  let existingNetworks: Record<string, NetworkRecord> = {};
  if (fs.existsSync(deploymentPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(deploymentPath, "utf8")) as Partial<DeploymentFile>;
      if (prev.networks) existingNetworks = prev.networks;
      else if (prev.address && prev.chainId && prev.deployedBy) {
        existingNetworks[prev.chainId] = {
          address: prev.address,
          chainId: prev.chainId,
          deployedBy: prev.deployedBy,
          deployedAt: new Date().toISOString()
        };
      }
    } catch {
      existingNetworks = {};
    }
  }
  existingNetworks[chainId] = record;

  const output: DeploymentFile = {
    address,
    chainId,
    deployedBy: deployer.address,
    txHash: record.txHash,
    blockNumber: record.blockNumber,
    gasUsed: record.gasUsed,
    networks: existingNetworks
  };
  fs.writeFileSync(deploymentPath, JSON.stringify(output, null, 2) + "\n");

  const frontendEnvPath = path.join(__dirname, "..", "frontend", ".env");
  const envMap = parseEnv(frontendEnvPath);
  envMap.VITE_ESCROW_ADDRESS = address;
  envMap.VITE_CHAIN_ID = chainId;
  if (chainId === "31337") envMap.VITE_LOCAL_ESCROW_ADDRESS = address;
  if (chainId === "11155111") envMap.VITE_SEPOLIA_ESCROW_ADDRESS = address;
  if (!envMap.VITE_SEPOLIA_RPC_URL) {
    envMap.VITE_SEPOLIA_RPC_URL =
      (process.env.SEPOLIA_RPC_URL || "").trim() || "https://ethereum-sepolia-rpc.publicnode.com";
  }

  const orderedKeys = [
    "VITE_ESCROW_ADDRESS",
    "VITE_CHAIN_ID",
    "VITE_LOCAL_ESCROW_ADDRESS",
    "VITE_SEPOLIA_ESCROW_ADDRESS",
    "VITE_SEPOLIA_RPC_URL"
  ];
  const envLines = [
    ...orderedKeys.filter((k) => envMap[k]).map((k) => `${k}=${envMap[k]}`),
    ...Object.keys(envMap)
      .filter((k) => !orderedKeys.includes(k))
      .map((k) => `${k}=${envMap[k]}`)
  ];
  fs.writeFileSync(frontendEnvPath, envLines.join("\n") + "\n");

  console.log(`Escrow deployed to ${address} (tx ${record.txHash || "n/a"}, gas ${record.gasUsed || "n/a"})`);
  if (chainId === "11155111") {
    console.log(`Sepolia Etherscan: https://sepolia.etherscan.io/address/${address}`);
    console.log(`Verify with: npx hardhat verify --network sepolia ${address} ${deployer.address} ${deployer.address}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
