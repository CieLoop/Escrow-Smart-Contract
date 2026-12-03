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

export const contractAddress = (import.meta.env.VITE_ESCROW_ADDRESS || "") as `0x${string}`;
