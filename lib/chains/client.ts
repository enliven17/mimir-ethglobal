/**
 * Hedera as a viem chain, its RPC transport (the configured URLs in order) and a read-only client. viem core only.
 * Also the USDC balance read in index units (18 dp).
 */
import { createPublicClient, defineChain, fallback, http, parseAbi, type Address, type HttpTransportConfig, type PublicClient, type Transport } from "viem";

import { toIndexUnits } from "./amounts";
import type { MarketChain } from "./registry";

export function viemChainOf(c: MarketChain) {
  return defineChain({
    id: c.chainId,
    name: c.name,
    // The relay reports HBAR in 18-dp weibars.
    nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 },
    rpcUrls: { default: { http: c.rpcUrls } },
    blockExplorers: { default: { name: c.explorerName, url: c.explorer } },
  });
}

/** Server-only RPC headers (HEDERA_RPC_HEADERS, JSON); never in the browser. */
function serverRpcHeaders(_c: MarketChain): Record<string, string> | undefined {
  if (typeof window !== "undefined") return undefined;
  const raw = process.env.HEDERA_RPC_HEADERS?.trim();
  if (!raw) return undefined;
  try {
    const h = JSON.parse(raw) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(h).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  } catch {
    return undefined;
  }
}

export function chainTransport(c: MarketChain, opts?: HttpTransportConfig): Transport {
  const urls = c.rpcUrls.length ? c.rpcUrls : [c.rpcUrl];
  const headers = serverRpcHeaders(c);
  const o: HttpTransportConfig | undefined = headers
    ? { ...opts, fetchOptions: { ...opts?.fetchOptions, headers: { ...(opts?.fetchOptions?.headers as Record<string, string> | undefined), ...headers } } }
    : opts;
  return urls.length === 1 ? http(urls[0], o) : fallback(urls.map((u) => http(u, o)));
}

const clients = new Map<string, PublicClient>();

/** One cached read client per chain config. */
export function chainPublicClient(c: MarketChain): PublicClient {
  const key = `${c.id}:${c.chainId}:${c.rpcUrls.join(",")}`;
  let client = clients.get(key);
  if (!client) {
    client = createPublicClient({ chain: viemChainOf(c), transport: chainTransport(c) }) as PublicClient;
    clients.set(key, client);
  }
  return client;
}

export const ERC20_ABI = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transfer(address to, uint256 amount) returns (bool)",
]);

/** USDC held, in index units: the ERC-20 facade's balance, scaled up from 6 dp. */
export async function usdcBalanceWei(c: MarketChain, address: Address, client: PublicClient = chainPublicClient(c)): Promise<bigint> {
  const raw = await client.readContract({ address: c.usdc.address, abi: ERC20_ABI, functionName: "balanceOf", args: [address] });
  return toIndexUnits(c, raw);
}

/** HBAR held for gas, in the relay's 18-dp weibars. */
export async function gasBalanceWei(c: MarketChain, address: Address, client: PublicClient = chainPublicClient(c)): Promise<bigint> {
  return client.getBalance({ address });
}

/** The USDC allowance `owner` gave `spender`, in index units. */
export async function usdcAllowanceWei(c: MarketChain, owner: Address, spender: Address, client: PublicClient = chainPublicClient(c)): Promise<bigint> {
  const raw = await client.readContract({ address: c.usdc.address, abi: ERC20_ABI, functionName: "allowance", args: [owner, spender] });
  return toIndexUnits(c, raw);
}
