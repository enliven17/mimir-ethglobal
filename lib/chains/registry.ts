/**
 * The market chain: Hedera, reached over its EVM JSON-RPC relay (Hashio by default), with its own contracts
 * (docs/CHAINS.md).
 *
 *   id        "hedera": the key stored with every indexed row (convex/schema.ts) and used in URLs
 *             (/arena/hedera/<kind>/<id>)
 *   usdc      Circle's USDC as a Hedera Token Service token, used through its ERC-20 facade (6 dp, pulled with
 *             transferFrom after an approve; no EIP-2612 permit). Gas is HBAR.
 *   contracts MimirPoolErc20 (two-sided pools) and MimirFees, plus MimirV3Erc20 (VS duels) when set; null until
 *             deployed. Without the pool contract the chain is disabled: no index, no oracle, no UI, never a crash.
 *
 * Amounts, everywhere off chain (Convex rows, quotes, the UI, agent sizing), are in one unit: USDC with 18 decimals
 * ("index units"). The indexer scales 6-dp amounts up by 1e12 on the way in; transaction builders scale back down
 * (lib/chains/amounts.ts), refusing sub-unit dust.
 *
 * Env: NEXT_PUBLIC_HEDERA_* in the browser, HEDERA_* on the backend (serverMarketChains).
 *
 * Pure and isomorphic (strings only), so the browser, the routes and the Convex jobs share it.
 */
import { getAddress } from "viem";

export type MarketChainId = "hedera";
export const MARKET_CHAIN_IDS: readonly MarketChainId[] = ["hedera"];
export type ChainNetwork = "testnet" | "mainnet";

export interface MarketChain {
  id: MarketChainId;
  /** Short name for badges and copy. */
  label: string;
  /** The network's full name: "Hedera Testnet", "Hedera". */
  name: string;
  network: ChainNetwork;
  chainId: number;
  /** Tried in order (a public relay can rate-limit); rpcUrl is the first. */
  rpcUrls: string[];
  rpcUrl: string;
  /** HashScan for the network, e.g. https://hashscan.io/testnet. */
  explorer: string;
  explorerName: string;
  /** Gas is HBAR; the relay reports balances in 18-dp weibars. */
  gas: { symbol: "HBAR"; decimals: 18 };
  usdc: {
    kind: "erc20";
    /** On-chain decimals of the amounts the contracts take and emit. */
    decimals: 6;
    address: `0x${string}`;
    /** The HTS token id ("0.0.429274"), for HashScan links, token association and x402 prices. */
    tokenId: string;
    /** What the UI calls it: "USDC" (Circle's) or "mUSD" (Mimir's testnet stake token). */
    symbol: string;
    permit: false;
  };
  contracts: {
    mimirV3: `0x${string}` | null;
    mimirPool: `0x${string}` | null;
    mimirFees: `0x${string}` | null;
    /** The first block worth indexing (the deploy block). */
    fromBlock: bigint;
    /** The contracts' minimum stake, in index units (18 dp). */
    minStakeWei: bigint;
  };
  enabled: boolean;
}

/** Circle's USDC on Hedera (HTS token, ERC-20 facade at the token's long-zero address). */
export const HEDERA_USDC = {
  mainnet: { tokenId: "0.0.456858", address: "0x000000000000000000000000000000000006f89a" },
  testnet: { tokenId: "0.0.429274", address: "0x0000000000000000000000000000000000068cda" },
} as const;

export interface HederaEnv {
  /** "mainnet", or "testnet" (default). */
  network?: string;
  rpcUrl?: string;
  explorer?: string;
  mimirV3?: string;
  mimirPool?: string;
  mimirFees?: string;
  usdc?: string;
  /** Another HTS stake token (6 decimals) by id, e.g. mUSD on testnet; its address is derived from the id. */
  usdcTokenId?: string;
  usdcSymbol?: string;
  fromBlock?: string;
  /** Decimal USDC, e.g. "0.1": what the contracts were deployed with. */
  minStake?: string;
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
// Lowercased then checksummed: a hand-typed address with the wrong mixed case would otherwise make viem refuse every call.
const addressOrNull = (v: string | undefined) => (v && ADDRESS.test(v.trim()) ? getAddress(v.trim().toLowerCase()) : null);
const blockOf = (v: string | undefined) => (v && /^\d+$/.test(v.trim()) ? BigInt(v.trim()) : 0n);

/** An HTS token's EVM address: its entity number as a long-zero address ("0.0.429274" → 0x…068cda). */
export function tokenAddress(tokenId: string): `0x${string}` {
  return `0x${BigInt(tokenId.split(".")[2]).toString(16).padStart(40, "0")}`;
}

/** A comma list of RPC URLs, tried in order. */
export function parseRpcUrls(value: string | undefined): string[] {
  return (value ?? "").split(",").map((u) => u.trim()).filter(Boolean);
}

/** "0.1" → 18-dp index units; `fallback` when unset or malformed. */
export function minStakeIndexUnits(value: string | undefined, fallback: bigint): bigint {
  const m = /^(\d+)(?:\.(\d{1,6}))?$/.exec(value?.trim() ?? "");
  if (!m) return fallback;
  return BigInt(m[1]) * 10n ** 18n + BigInt((m[2] ?? "").padEnd(18, "0"));
}

export function parseNetwork(value: string | undefined): ChainNetwork {
  return value?.trim() === "mainnet" ? "mainnet" : "testnet";
}

/** Hedera (testnet 296 by default, mainnet 295) as the market chain. Never throws: Hashio is the fallback relay. */
export function hederaMarketChain(env: HederaEnv = {}): MarketChain {
  const network = parseNetwork(env.network);
  const mainnet = network === "mainnet";
  const rpcUrls = parseRpcUrls(env.rpcUrl);
  if (!rpcUrls.length) rpcUrls.push(mainnet ? "https://mainnet.hashio.io/api" : "https://testnet.hashio.io/api");
  // A custom stake token (mUSD) replaces Circle's USDC wholesale: id, long-zero address and symbol.
  const custom = /^0\.0\.\d+$/.test(env.usdcTokenId?.trim() ?? "") ? env.usdcTokenId!.trim() : null;
  const usdc = custom ? { tokenId: custom, address: tokenAddress(custom) } : HEDERA_USDC[network];
  const contracts = {
    mimirV3: addressOrNull(env.mimirV3),
    mimirPool: addressOrNull(env.mimirPool),
    mimirFees: addressOrNull(env.mimirFees),
    fromBlock: blockOf(env.fromBlock),
    minStakeWei: minStakeIndexUnits(env.minStake, 100_000_000_000_000_000n),
  };
  return {
    id: "hedera",
    label: "Hedera",
    name: mainnet ? "Hedera" : "Hedera Testnet",
    network,
    chainId: mainnet ? 295 : 296,
    rpcUrls,
    rpcUrl: rpcUrls[0],
    explorer: env.explorer?.trim() || `https://hashscan.io/${network}`,
    explorerName: "HashScan",
    gas: { symbol: "HBAR", decimals: 18 },
    usdc: {
      kind: "erc20",
      decimals: 6,
      address: custom ? getAddress(usdc.address) : (addressOrNull(env.usdc) ?? getAddress(usdc.address)),
      tokenId: usdc.tokenId,
      symbol: env.usdcSymbol?.trim() || (custom ? "mUSD" : "USDC"),
      permit: false,
    },
    contracts,
    // Pools are the market; VS duels switch on when MimirV3 is configured too.
    enabled: Boolean(contracts.mimirPool),
  };
}

export interface MarketChains {
  chains: Record<MarketChainId, MarketChain>;
  /** Enabled chains (configured). */
  enabled: MarketChainId[];
  /** Where a new market goes. */
  defaultChain: MarketChainId;
}

export function marketChains(env: { hedera: HederaEnv }): MarketChains {
  const hedera = hederaMarketChain(env.hedera);
  return { chains: { hedera }, enabled: hedera.enabled ? ["hedera"] : [], defaultChain: "hedera" };
}

// Literal `process.env.NEXT_PUBLIC_*` reads: Next inlines only those into the browser bundle.
export const MARKET_CHAINS: MarketChains = marketChains({
  hedera: {
    network: process.env.NEXT_PUBLIC_HEDERA_NETWORK,
    rpcUrl: process.env.NEXT_PUBLIC_HEDERA_RPC,
    explorer: process.env.NEXT_PUBLIC_HEDERA_EXPLORER,
    mimirV3: process.env.NEXT_PUBLIC_MIMIR_V3_ADDRESS,
    mimirPool: process.env.NEXT_PUBLIC_MIMIR_POOL_ADDRESS,
    mimirFees: process.env.NEXT_PUBLIC_MIMIR_FEES_ADDRESS,
    usdc: process.env.NEXT_PUBLIC_MIMIR_USDC_ADDRESS,
    usdcTokenId: process.env.NEXT_PUBLIC_MIMIR_USDC_TOKEN_ID,
    usdcSymbol: process.env.NEXT_PUBLIC_MIMIR_USDC_SYMBOL,
    fromBlock: process.env.NEXT_PUBLIC_MIMIR_FROM_BLOCK,
    minStake: process.env.NEXT_PUBLIC_MIMIR_MIN_STAKE,
  },
});

/** The stake token's symbol for UI copy: "mUSD" (Mimir's testnet token) or "USDC" (Circle's). */
export const STAKE_TOKEN = MARKET_CHAINS.chains.hedera.usdc.symbol;

/** Whether the stake token is Circle's USDC (its faucet and issuer apply), not a custom token like mUSD. */
export const isCircleUsdc = (chain: MarketChain): boolean => chain.usdc.tokenId === HEDERA_USDC[chain.network].tokenId;

/** The backend's view (Convex jobs, server routes that run there): the same chain from the non-public env names. */
export function serverMarketChains(e: Record<string, string | undefined> = process.env): MarketChains {
  return marketChains({
    hedera: {
      network: e.HEDERA_NETWORK,
      rpcUrl: e.HEDERA_RPC,
      mimirV3: e.MIMIR_V3_ADDRESS,
      mimirPool: e.MIMIR_POOL_ADDRESS,
      mimirFees: e.MIMIR_FEES_ADDRESS,
      usdc: e.MIMIR_USDC_ADDRESS,
      usdcTokenId: e.MIMIR_USDC_TOKEN_ID ?? e.NEXT_PUBLIC_MIMIR_USDC_TOKEN_ID,
      usdcSymbol: e.MIMIR_USDC_SYMBOL ?? e.NEXT_PUBLIC_MIMIR_USDC_SYMBOL,
      fromBlock: e.MIMIR_FROM_BLOCK,
      minStake: e.MIMIR_MIN_STAKE,
    },
  });
}

export const isMarketChainId = (v: unknown): v is MarketChainId => v === "hedera";

/** The chain's config from the public registry (browser and routes). */
export const marketChain = (id: MarketChainId = "hedera"): MarketChain => MARKET_CHAINS.chains[id];

/** HashScan paths: /transaction/<hash>, /account/<0x address>. */
export function explorerUrl(chain: MarketChain, kind: "tx" | "address", id: string): string {
  return `${chain.explorer}/${kind === "tx" ? "transaction" : "account"}/${id}`;
}

/** The market contract for a kind, or null when not configured. */
export const marketContract = (chain: MarketChain, kind: "vs" | "pool"): `0x${string}` | null =>
  kind === "vs" ? chain.contracts.mimirV3 : chain.contracts.mimirPool;
