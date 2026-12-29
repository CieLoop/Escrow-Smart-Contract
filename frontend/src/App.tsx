import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createPublicClient, createWalletClient, custom, fallback, formatEther, http,
  getAddress, isAddress, parseEther, type Address, type Hash
} from "viem";
import { sepolia } from "viem/chains";
import { escrowAbi, getContractAddress, SEPOLIA_RPC_URLS } from "./contract";

type TxState = "Idle" | "Prompting Signature" | "Pending on-chain" | "Confirmed" | "Failed";
type Deal = {
  id: bigint;
  buyer: Address;
  seller: Address;
  amount: bigint;
  expiry: bigint;
  status: number;
  description: string;
};

const statusNames = ["Funded", "Released", "Refunded", "Disputed", "Resolved"];
const hardhatLocal = {
  id: 31337,
  name: "Hardhat Localhost",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
  testnet: true
} as const;

const NETWORK_PARAMS = {
  31337: {
    chainId: "0x7a69",
    chainName: "Hardhat Localhost 8545",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: ["http://127.0.0.1:8545"]
  },
  11155111: {
    chainId: "0xaa36a7",
    chainName: "Ethereum Sepolia",
    nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
    blockExplorerUrls: ["https://sepolia.etherscan.io"]
  }
} as const;

function getProvider(): Eip1193Provider | undefined {
  return (window as Window & { ethereum?: Eip1193Provider }).ethereum;
}

function shorten(value: string) {
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

function txStateClass(state: TxState) {
  if (state === "Confirmed") return "ok";
  if (state === "Failed") return "err";
  if (state === "Prompting Signature" || state === "Pending on-chain") return "info";
  return "";
}

function errorMessage(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  const lower = text.toLowerCase();
  if (lower.includes("user rejected") || lower.includes("user denied")) {
    return "The wallet signature was rejected.";
  }
  if (text.includes("InvalidAddress")) return "Invalid wallet address or unauthorized party for this action.";
  if (text.includes("CannotSelfDeal")) return "The seller must be a different wallet from the buyer.";
  if (text.includes("InvalidAmount")) return "Enter an amount greater than 0 ETH.";
  if (text.includes("InvalidExpiry")) return "Expiry must be in the future.";
  if (text.includes("DealNotFound")) return "Deal not found on this contract.";
  if (text.includes("NotBuyer")) return "Only the buyer can perform this action.";
  if (text.includes("NotArbiter")) return "Only the configured arbiter can resolve a dispute.";
  if (text.includes("InvalidStatus")) return "This deal cannot perform that action in its current state.";
  if (text.includes("ExpiryNotReached")) return "The refund time has not been reached yet.";
  if (text.includes("NoCredit")) return "You have no withdrawable credit yet.";
  if (text.includes("TransferFailed")) return "ETH withdrawal transfer failed.";
  if (lower.includes("transaction reverted")) return "Transaction reverted on-chain.";
  if (lower.includes("nonce too low")) {
    return "The wallet nonce is stale. Reset the Localhost 31337 account in MetaMask, then retry.";
  }
  if (lower.includes("no bytecode") || lower.includes("unrecognizedcontract")) {
    return "No Escrow contract exists at this address on the selected network. Deploy it again and reload the app.";
  }
  return text.length > 180 ? `${text.slice(0, 177)}...` : text;
}

export default function App() {
  const [account, setAccount] = useState<Address>();
  const [chainId, setChainId] = useState<number>();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [arbiterAddress, setArbiterAddress] = useState<Address>();
  const [withdrawableBalance, setWithdrawableBalance] = useState<bigint>(0n);
  const [txState, setTxState] = useState<TxState>("Idle");
  const [notice, setNotice] = useState("");
  const [txHash, setTxHash] = useState<Hash>();
  const [seller, setSeller] = useState("");
  const [amount, setAmount] = useState("");
  const [hours, setHours] = useState("24");
  const [description, setDescription] = useState("");

  const correctNetwork = chainId === 31337 || chainId === 11155111;
  const activeContractAddress = getContractAddress(chainId);
  const isBusy = txState === "Prompting Signature" || txState === "Pending on-chain";
  const isConnectedArbiter = Boolean(
    account && arbiterAddress && account.toLowerCase() === arbiterAddress.toLowerCase()
  );

  const chain = chainId === 31337 ? hardhatLocal : sepolia;
  const publicClient = useMemo(() => {
    if (chain.id === 31337) {
      return createPublicClient({ chain: hardhatLocal, transport: http() });
    }
    const provider = getProvider();
    const transports = [
      ...SEPOLIA_RPC_URLS.map((url) => http(url)),
      ...(provider ? [custom(provider)] : [])
    ];
    return createPublicClient({
      chain: sepolia,
      transport: fallback(transports)
    });
  }, [chain]);

  const ensureContract = useCallback(async () => {
    if (!activeContractAddress) {
      if (chainId === 11155111) {
        throw new Error(
          "Connected to Sepolia (11155111). Run npm run deploy:sepolia in web3/ to deploy Escrow and set VITE_SEPOLIA_ESCROW_ADDRESS."
        );
      }
      throw new Error("Set VITE_LOCAL_ESCROW_ADDRESS or VITE_ESCROW_ADDRESS in frontend/.env and restart Vite.");
    }
    const code = await publicClient.getBytecode({ address: activeContractAddress });
    if (!code || code === "0x") {
      throw new Error("No bytecode at the configured Escrow address (UnrecognizedContract).");
    }
    return activeContractAddress;
  }, [activeContractAddress, chainId, publicClient]);

  const loadState = useCallback(async () => {
    if (!chainId || (chainId !== 31337 && chainId !== 11155111)) {
      setDeals([]);
      setWithdrawableBalance(0n);
      setArbiterAddress(undefined);
      return;
    }
    const targetAddress = await ensureContract();
    const [count, contractArbiter, credit] = await Promise.all([
      publicClient.readContract({ address: targetAddress, abi: escrowAbi, functionName: "dealCount" }),
      publicClient.readContract({ address: targetAddress, abi: escrowAbi, functionName: "arbiter" }),
      account
        ? publicClient.readContract({
            address: targetAddress,
            abi: escrowAbi,
            functionName: "withdrawable",
            args: [account]
          })
        : Promise.resolve(0n)
    ]);
    const values = await Promise.all(
      Array.from({ length: Number(count) }, (_, i) =>
        publicClient
          .readContract({ address: targetAddress, abi: escrowAbi, functionName: "getDeal", args: [BigInt(i)] })
          .then((deal) => ({
            id: BigInt(i),
            buyer: deal.buyer,
            seller: deal.seller,
            amount: deal.amount,
            expiry: deal.expiry,
            status: Number(deal.status),
            description: deal.description
          }))
      )
    );
    setArbiterAddress(contractArbiter);
    setWithdrawableBalance(credit);
    setDeals(values.reverse());
  }, [account, chainId, ensureContract, publicClient]);

  async function getLocalNonce(): Promise<number | undefined> {
    if (chainId !== 31337 || !account) return undefined;
    return publicClient.getTransactionCount({ address: account, blockTag: "pending" });
  }

  async function connect() {
    const provider = getProvider();
    if (!provider) {
      setNotice("Install MetaMask or another EVM wallet to continue.");
      return;
    }
    try {
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as Address[];
      const id = (await provider.request({ method: "eth_chainId" })) as string;
      setAccount(accounts[0]);
      setChainId(Number.parseInt(id, 16));
      setNotice("");
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }

  async function switchNetwork(targetChainId: 31337 | 11155111) {
    const provider = getProvider();
    if (!provider) {
      setNotice("Install MetaMask or another EVM wallet to switch networks.");
      return;
    }
    const params = NETWORK_PARAMS[targetChainId];
    try {
      setNotice("");
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: params.chainId }]
      });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      if (code === 4902) {
        try {
          await provider.request({
            method: "wallet_addEthereumChain",
            params: [params]
          });
          return;
        } catch (addErr) {
          setNotice(errorMessage(addErr));
          return;
        }
      }
      setNotice(errorMessage(error));
    }
  }

  async function sendTransaction(action: () => Promise<Hash>): Promise<boolean> {
    try {
      setNotice("");
      setTxHash(undefined);
      setTxState("Prompting Signature");
      const hash = await action();
      setTxHash(hash);
      setTxState("Pending on-chain");
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status === "reverted") {
        throw new Error("Transaction reverted on-chain.");
      }
      setTxState("Confirmed");
      await loadState();
      return true;
    } catch (error) {
      setTxState("Failed");
      setNotice(errorMessage(error));
      return false;
    }
  }

  async function prepareWalletWrite() {
    if (!account) {
      throw new Error("Connect your wallet first.");
    }
    if (!correctNetwork) {
      throw new Error("Switch MetaMask to Hardhat Localhost (31337) or Sepolia (11155111).");
    }
    const provider = getProvider();
    if (!provider) {
      throw new Error("Install MetaMask or another EVM wallet before sending a transaction.");
    }
    const targetAddress = await ensureContract();
    const wallet = createWalletClient({ account, chain, transport: custom(provider) });
    const nonce = await getLocalNonce();
    return { wallet, account, nonce, targetAddress };
  }

  async function createDeal(event: React.FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    try {
      if (!isAddress(seller)) throw new Error("InvalidAddress");
      const value = parseEther(amount);
      const parsedHours = Number(hours);
      if (value === 0n) throw new Error("InvalidAmount");
      if (!Number.isFinite(parsedHours) || parsedHours <= 0) throw new Error("InvalidExpiry");
      const { wallet, account: signer, nonce, targetAddress } = await prepareWalletWrite();
      if (getAddress(seller) === getAddress(signer)) throw new Error("CannotSelfDeal");
      const expiry = BigInt(Math.floor(Date.now() / 1000) + Math.floor(parsedHours * 3600));
      const { request } = await publicClient.simulateContract({
        account: signer,
        address: targetAddress,
        abi: escrowAbi,
        functionName: "createDeal",
        args: [getAddress(seller), expiry, description],
        value
      });
      const ok = await sendTransaction(() =>
        wallet.writeContract(nonce === undefined ? request : { ...request, nonce })
      );
      if (ok) {
        setAmount("");
        setDescription("");
      }
    } catch (error) {
      setTxState("Failed");
      setNotice(errorMessage(error));
    }
  }

  async function act(name: "release" | "dispute" | "refundAfterExpiry", id: bigint) {
    if (isBusy) return;
    try {
      const { wallet, account: signer, nonce, targetAddress } = await prepareWalletWrite();
      const { request } = await publicClient.simulateContract({
        account: signer,
        address: targetAddress,
        abi: escrowAbi,
        functionName: name,
        args: [id]
      });
      await sendTransaction(() =>
        wallet.writeContract(nonce === undefined ? request : { ...request, nonce })
      );
    } catch (error) {
      setTxState("Failed");
      setNotice(errorMessage(error));
    }
  }

  async function resolve(id: bigint, sellerPaid: boolean) {
    if (isBusy) return;
    try {
      const { wallet, account: signer, nonce, targetAddress } = await prepareWalletWrite();
      const { request } = await publicClient.simulateContract({
        account: signer,
        address: targetAddress,
        abi: escrowAbi,
        functionName: "resolveDispute",
        args: [id, sellerPaid]
      });
      await sendTransaction(() =>
        wallet.writeContract(nonce === undefined ? request : { ...request, nonce })
      );
    } catch (error) {
      setTxState("Failed");
      setNotice(errorMessage(error));
    }
  }

  async function withdraw() {
    if (isBusy) return;
    try {
      const { wallet, account: signer, nonce, targetAddress } = await prepareWalletWrite();
      const { request } = await publicClient.simulateContract({
        account: signer,
        address: targetAddress,
        abi: escrowAbi,
        functionName: "withdraw"
      });
      await sendTransaction(() =>
        wallet.writeContract(nonce === undefined ? request : { ...request, nonce })
      );
    } catch (error) {
      setTxState("Failed");
      setNotice(errorMessage(error));
    }
  }

  async function handleRefresh() {
    try {
      setNotice("");
      await loadState();
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }

  useEffect(() => {
    const provider = getProvider();
    if (!provider) return;

    Promise.all([
      provider.request({ method: "eth_accounts" }) as Promise<Address[]>,
      provider.request({ method: "eth_chainId" }) as Promise<string>
    ])
      .then(([accounts, id]) => {
        setAccount(accounts[0]);
        setChainId(Number.parseInt(id, 16));
      })
      .catch(() => undefined);

    const onAccounts = (accounts: unknown) => setAccount((accounts as Address[])[0]);
    const onChain = (id: unknown) => {
      setChainId(Number.parseInt(String(id), 16));
      setTxHash(undefined);
      setTxState("Idle");
      setNotice("");
    };
    provider.on?.("accountsChanged", onAccounts);
    provider.on?.("chainChanged", onChain);
    return () => {
      provider.removeListener?.("accountsChanged", onAccounts);
      provider.removeListener?.("chainChanged", onChain);
    };
  }, []);

  useEffect(() => {
    if (!chainId) return;
    if (!correctNetwork) {
      setDeals([]);
      setWithdrawableBalance(0n);
      setArbiterAddress(undefined);
      return;
    }
    loadState().catch((error) => {
      setDeals([]);
      setWithdrawableBalance(0n);
      setArbiterAddress(undefined);
      setNotice(errorMessage(error));
    });
  }, [chainId, correctNetwork, loadState]);

  const networkLabel =
    chainId === 11155111
      ? "Sepolia (11155111)"
      : chainId === 31337
      ? "Localhost (31337)"
      : chainId
      ? `Chain ${chainId}`
      : "No chain detected";

  return (
    <main>
      <header>
        <div>
          <p className="eyebrow">EVM DAPP / P2P ESCROW</p>
          <h1>Trustless settlement.</h1>
          <p className="subtitle">Lock ETH until delivery, release it transparently, or let an arbiter resolve a dispute.</p>
        </div>
        <div className="header-actions">
          <button className="small" onClick={() => switchNetwork(11155111)} disabled={chainId === 11155111 || isBusy}>
            Sepolia
          </button>
          <button className="small" onClick={() => switchNetwork(31337)} disabled={chainId === 31337 || isBusy}>
            Localhost
          </button>
          <button onClick={connect}>{account ? shorten(account) : "Connect wallet"}</button>
        </div>
      </header>
      <section className="status">
        <span className={account ? "ok" : "warn"}>{account ? "● Wallet connected" : "● Wallet disconnected"}</span>
        <span>{networkLabel}</span>
        <span className={correctNetwork ? "ok" : "warn"}>{correctNetwork ? "Network supported" : "Use Localhost or Sepolia"}</span>
        {activeContractAddress &&
          (chainId === 11155111 ? (
            <a href={`https://sepolia.etherscan.io/address/${activeContractAddress}`} target="_blank" rel="noreferrer">
              Contract {shorten(activeContractAddress)} ↗
            </a>
          ) : (
            <span className="tx-hash" title={activeContractAddress}>
              Contract {shorten(activeContractAddress)}
            </span>
          ))}
        {isConnectedArbiter && <span className="role-pill">Arbiter</span>}
        <span className={txStateClass(txState)}>Transaction: {txState}</span>
        {txHash &&
          (chainId === 11155111 ? (
            <a href={`https://sepolia.etherscan.io/tx/${txHash}`} target="_blank" rel="noreferrer">
              View on Etherscan ↗
            </a>
          ) : (
            <span className="tx-hash" title={txHash}>
              Tx: {shorten(txHash)} (Localhost)
            </span>
          ))}
      </section>
      {notice && <p className="notice">{notice}</p>}
      <section className="grid">
        <form className="card" onSubmit={createDeal}>
          <h2>Create escrow</h2>
          <p className="muted">The buyer funds the contract. The seller cannot withdraw until release or arbitration.</p>
          <label>
            Seller address
            <input required value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="0x..." />
          </label>
          <div className="row">
            <label>
              Amount (ETH)
              <input required type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <label>
              Expiry (hours)
              <input required type="number" min="1" value={hours} onChange={(e) => setHours(e.target.value)} />
            </label>
          </div>
          <label>
            Order reference
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="IPFS CID, invoice, or delivery note" />
          </label>
          <button className="primary" disabled={!account || !correctNetwork || !activeContractAddress || isBusy}>
            {isBusy ? "Processing..." : "Fund escrow"}
          </button>
        </form>
        <div className="card">
          <div className="card-heading">
            <div>
              <h2>Deals</h2>
              <p className="muted">
                On-chain records, newest first
                {arbiterAddress ? ` · Arbiter ${shorten(arbiterAddress)}` : ""}
              </p>
            </div>
            <button className="small" onClick={handleRefresh} disabled={isBusy}>
              Refresh
            </button>
          </div>
          {deals.length === 0 ? (
            <p className="empty">No deals found. Deploy the contract and create the first escrow.</p>
          ) : (
            deals.map((deal) => {
              const isBuyer = account?.toLowerCase() === deal.buyer.toLowerCase();
              const isSeller = account?.toLowerCase() === deal.seller.toLowerCase();
              return (
                <article className="deal" key={deal.id.toString()}>
                  <div className="deal-top">
                    <strong>Deal #{deal.id.toString()}</strong>
                    <span className={`badge s${deal.status}`}>{statusNames[deal.status]}</span>
                  </div>
                  <p>
                    {formatEther(deal.amount)} ETH · {deal.description || "No reference"}
                  </p>
                  <small>
                    Buyer {shorten(deal.buyer)} · Seller {shorten(deal.seller)} · Expires{" "}
                    {new Date(Number(deal.expiry) * 1000).toLocaleString()}
                  </small>
                  <div className="actions">
                    {(deal.status === 0 || deal.status === 3) && isBuyer && (
                      <button disabled={isBusy} onClick={() => act("release", deal.id)}>
                        Release
                      </button>
                    )}
                    {deal.status === 0 && (isBuyer || isSeller) && (
                      <button disabled={isBusy} onClick={() => act("dispute", deal.id)}>
                        Dispute
                      </button>
                    )}
                    {(deal.status === 0 || deal.status === 3) && isBuyer && (
                      <button disabled={isBusy} onClick={() => act("refundAfterExpiry", deal.id)}>
                        Refund after expiry
                      </button>
                    )}
                    {deal.status === 3 && isConnectedArbiter && (
                      <>
                        <button disabled={isBusy} onClick={() => resolve(deal.id, true)}>
                          Resolve: Pay seller
                        </button>
                        <button disabled={isBusy} onClick={() => resolve(deal.id, false)}>
                          Resolve: Refund buyer
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
      <section className="card withdraw">
        <div>
          <h2>Withdrawable balance</h2>
          <p className="balance">{formatEther(withdrawableBalance)} ETH</p>
          <p className="muted">Payments use pull withdrawals to avoid external-call risks during deal settlement.</p>
        </div>
        <button
          onClick={withdraw}
          disabled={!account || !correctNetwork || !activeContractAddress || withdrawableBalance === 0n || isBusy}
        >
          {isBusy ? "Processing..." : "Withdraw credit"}
        </button>
      </section>
    </main>
  );
}

interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}
