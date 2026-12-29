import { isAddress, type Address } from "viem";

export const escrowAbi = [
  {
    type: "function",
    name: "createDeal",
    stateMutability: "payable",
    inputs: [
      { name: "seller", type: "address" },
      { name: "expiry", type: "uint64" },
      { name: "description", type: "string" }
    ],
    outputs: [{ name: "dealId", type: "uint256" }]
  },
  {
    type: "function",
    name: "dealCount",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }]
  },
  {
    type: "function",
    name: "getDeal",
    stateMutability: "view",
    inputs: [{ name: "dealId", type: "uint256" }],
    outputs: [
      {
        name: "deal",
        type: "tuple",
        components: [
          { name: "buyer", type: "address" },
          { name: "seller", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "expiry", type: "uint64" },
          { name: "status", type: "uint8" },
          { name: "description", type: "string" }
        ]
      }
    ]
  },
  {
    type: "function",
    name: "withdrawable",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ type: "uint256" }]
  },
  {
    type: "function",
    name: "arbiter",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "address" }]
  },
  {
    type: "function",
    name: "release",
    stateMutability: "nonpayable",
    inputs: [{ name: "dealId", type: "uint256" }],
    outputs: []
  },
  {
    type: "function",
    name: "dispute",
    stateMutability: "nonpayable",
    inputs: [{ name: "dealId", type: "uint256" }],
    outputs: []
  },
  {
    type: "function",
    name: "refundAfterExpiry",
    stateMutability: "nonpayable",
    inputs: [{ name: "dealId", type: "uint256" }],
    outputs: []
  },
  {
    type: "function",
    name: "resolveDispute",
    stateMutability: "nonpayable",
    inputs: [
      { name: "dealId", type: "uint256" },
      { name: "sellerPaid", type: "bool" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "withdraw",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: []
  },
  { type: "error", name: "InvalidAddress", inputs: [] },
  { type: "error", name: "InvalidAmount", inputs: [] },
  { type: "error", name: "InvalidExpiry", inputs: [] },
  { type: "error", name: "DealNotFound", inputs: [] },
  { type: "error", name: "NotBuyer", inputs: [] },
  { type: "error", name: "NotArbiter", inputs: [] },
  { type: "error", name: "InvalidStatus", inputs: [] },
  { type: "error", name: "ExpiryNotReached", inputs: [] },
  { type: "error", name: "TransferFailed", inputs: [] },
  { type: "error", name: "NoCredit", inputs: [] },
  { type: "error", name: "CannotSelfDeal", inputs: [] }
] as const;

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const DEFAULT_SEPOLIA_ADDRESS = "0x9F837207A12f769b2c14F26dd6C06E8f4D52BF2b" as Address;

function normalizeAddress(value?: string): Address | undefined {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed.toLowerCase() === ZERO_ADDRESS || !isAddress(trimmed)) {
    return undefined;
  }
  return trimmed as Address;
}

const defaultAddress = normalizeAddress(import.meta.env.VITE_ESCROW_ADDRESS);
const defaultChainId = (import.meta.env.VITE_CHAIN_ID || "").trim();

export const localContractAddress =
  normalizeAddress(import.meta.env.VITE_LOCAL_ESCROW_ADDRESS) ||
  (defaultChainId !== "11155111" ? defaultAddress : undefined);

export const sepoliaContractAddress =
  normalizeAddress(import.meta.env.VITE_SEPOLIA_ESCROW_ADDRESS) ||
  (defaultChainId === "11155111" ? defaultAddress : undefined) ||
  DEFAULT_SEPOLIA_ADDRESS;

export const contractAddress = (defaultAddress || "") as `0x${string}`;

export function getContractAddress(chainId?: number): Address | undefined {
  if (chainId === 31337) return localContractAddress;
  if (chainId === 11155111) return sepoliaContractAddress;
  return undefined;
}

export const SEPOLIA_RPC_URLS = Array.from(
  new Set(
    [
      (import.meta.env.VITE_SEPOLIA_RPC_URL || "").trim(),
      "https://ethereum-sepolia-rpc.publicnode.com",
      "https://sepolia.drpc.org"
    ].filter(Boolean)
  )
);
