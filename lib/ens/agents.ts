/**
 * Mimir's agents by ENS name. The fleet lives under one parent (mimirmarkets.eth on Sepolia, ENSv2): each agent is a
 * subname whose records say who it is and how to reach and pay it, so the app, other agents and humans find an agent
 * by name instead of by a hard-coded address:
 *
 *   addr (60) and addr (chain 296)   the agent's EVM address: its Hedera account's alias
 *   agent-context                    what it does (ENSIP-26)
 *   agent-endpoint[web|mcp|a2a]      how to reach it (ENSIP-26)
 *   agent-endpoint[x402]             its paid API, priced in USDC on Hedera via x402
 *   hedera.account / hedera.hcs-topic  its Hedera account id and the HCS topic it publishes to
 *
 * Read live through the ENSv2 Universal Resolver; nothing here is cached beyond the caller's own revalidation.
 *
 *   ENS_RPC                    Sepolia RPC (default the public node)
 *   ENS_UNIVERSAL_RESOLVER     default the ENSv2 Universal Resolver proxy
 *   NEXT_PUBLIC_ENS_PARENT     default mimirmarkets.eth
 */
import { createPublicClient, http, type Address } from "viem";
import { sepolia } from "viem/chains";
import { normalize } from "viem/ens";

export const ENS_PARENT = process.env.NEXT_PUBLIC_ENS_PARENT?.trim() || "mimirmarkets.eth";
const UNIVERSAL_RESOLVER = (process.env.ENS_UNIVERSAL_RESOLVER?.trim() || "0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe") as Address;

/** ENSIP-11 coin type for an EVM chain id (Hedera testnet 296). */
export const evmCoinType = (chainId: number) => (0x80000000 | chainId) >>> 0;

export const AGENT_TEXT_KEYS = [
  "agent-context",
  "description",
  "agent-endpoint[web]",
  "agent-endpoint[mcp]",
  "agent-endpoint[a2a]",
  "agent-endpoint[x402]",
  "hedera.account",
  "hedera.hcs-topic",
] as const;

export interface EnsAgent {
  name: string;
  address: Address | null;
  /** The address the name gives for Hedera (chain 296), when set. */
  hederaAddress: Address | null;
  records: Partial<Record<(typeof AGENT_TEXT_KEYS)[number], string>>;
}

let client: ReturnType<typeof createPublicClient> | null = null;
const ens = () => (client ??= createPublicClient({ chain: sepolia, transport: http(process.env.ENS_RPC?.trim() || "https://ethereum-sepolia-rpc.publicnode.com") }));

/** `trader` → trader.mimirmarkets.eth; a full name is kept. */
export const agentName = (labelOrName: string) => (labelOrName.includes(".") ? labelOrName : `${labelOrName}.${ENS_PARENT}`);

/** One agent's identity from ENS, or null when the name does not resolve. */
export async function resolveAgent(labelOrName: string, chainId = 296): Promise<EnsAgent | null> {
  const name = normalize(agentName(labelOrName));
  const c = ens();
  const opts = { name, universalResolverAddress: UNIVERSAL_RESOLVER };
  const [address, hederaAddress, ...texts] = await Promise.all([
    c.getEnsAddress(opts).catch(() => null),
    c.getEnsAddress({ ...opts, coinType: BigInt(evmCoinType(chainId)) }).catch(() => null),
    ...AGENT_TEXT_KEYS.map((key) => c.getEnsText({ ...opts, key }).catch(() => null)),
  ]);
  const records = Object.fromEntries(AGENT_TEXT_KEYS.map((k, i) => [k, texts[i]]).filter(([, v]) => v)) as EnsAgent["records"];
  if (!address && !Object.keys(records).length) return null;
  return { name, address: address ?? null, hederaAddress: hederaAddress ?? null, records };
}

/** True when the name points at `expected` (case-insensitive) on Hedera, or on Ethereum when no Hedera address is set. */
export function agentVerified(agent: EnsAgent | null, expected: string | undefined): boolean {
  if (!agent || !expected) return false;
  const a = (agent.hederaAddress ?? agent.address)?.toLowerCase();
  return Boolean(a && a === expected.toLowerCase());
}

const accountCache = new Map<string, { value: string | null; at: number }>();

/** An agent's Hedera account id from its `hedera.account` record, cached for five minutes; null when unset. */
export async function agentHederaAccount(labelOrName: string, now = Date.now()): Promise<string | null> {
  const hit = accountCache.get(labelOrName);
  if (hit && now - hit.at < 300_000) return hit.value;
  const agent = await resolveAgent(labelOrName).catch(() => null);
  const raw = agent?.records["hedera.account"]?.trim();
  const value = raw && /^\d+\.\d+\.\d+$/.test(raw) ? raw : null;
  accountCache.set(labelOrName, { value, at: now });
  return value;
}
