import { ethers } from "hardhat";
import * as fs from "node:fs";
import * as path from "node:path";

async function main() {
  const [deployer] = await ethers.getSigners();
  const Escrow = await ethers.getContractFactory("Escrow");
  const escrow = await Escrow.deploy(deployer.address, deployer.address);
  await escrow.waitForDeployment();
  const address = await escrow.getAddress();
  const output = {
    address,
    chainId: (await ethers.provider.getNetwork()).chainId.toString(),
    deployedBy: deployer.address
  };
  fs.writeFileSync(path.join(__dirname, "..", "deployment.json"), JSON.stringify(output, null, 2));
  const frontendDir = path.join(__dirname, "..", "frontend");
  if (fs.existsSync(frontendDir)) {
    fs.writeFileSync(
      path.join(frontendDir, ".env"),
      `VITE_ESCROW_ADDRESS=${address}\nVITE_CHAIN_ID=${output.chainId}\n`
    );
  }
  console.log(`Escrow deployed to ${address}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
