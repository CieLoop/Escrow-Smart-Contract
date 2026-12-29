import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

dotenv.config();

const DEFAULT_SEPOLIA_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const rawKey = (process.env.DEPLOYER_PRIVATE_KEY || "").trim();
const hasValidKey = /^(0x)?[0-9a-fA-F]{64}$/.test(rawKey);

const networks: Record<string, object> = {
  hardhat: {},
  localhost: { url: "http://127.0.0.1:8545" },
  sepolia: {
    url: (process.env.SEPOLIA_RPC_URL || "").trim() || DEFAULT_SEPOLIA_RPC,
    chainId: 11155111,
    ...(hasValidKey ? { accounts: [rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`] } : {})
  }
};

export default {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 } }
  },
  networks,
  etherscan: { apiKey: process.env.ETHERSCAN_API_KEY || "" }
};
