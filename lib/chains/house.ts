/**
 * Mimir's own Circle developer-controlled wallets on Hedera (public addresses + Circle wallet ids, no keys):
 *
 *   house creator   HEDERA_CREATOR_WALLET   {"id","address"}
 *   council         HEDERA_COUNCIL_WALLETS  {"<slug>": {"id","address"}}   (scripts/hedera/council-wallets.ts)
 *
 * Circle has no Hedera code: they are its generic EVM wallets (EVM-TESTNET / EVM), signing only. Circle returns the
 * signed transaction and Mimir broadcasts it (lib/server/circle-sign.ts). They pay gas in HBAR that Mimir funds by hand.
 */
import type { ChainNetwork, MarketChainId } from "./registry";

export type CircleWallet = { id: string; address: `0x${string}` };
type Env = Record<string, string | undefined>;

function json<T>(raw: string | undefined): T | null {
  try {
    return JSON.parse(raw ?? "null") as T;
  } catch {
    return null;
  }
}

/** `chain` is kept for the callers' readability: Hedera is the one market chain. */
export function houseCreatorWallet(_chain: MarketChainId = "hedera", env: Env = process.env): CircleWallet | null {
  const w = json<{ id?: string; address?: string }>(env.HEDERA_CREATOR_WALLET);
  return w?.id && w?.address ? { id: w.id, address: String(w.address).toLowerCase() as `0x${string}` } : null;
}

export function councilWallets(env: Env = process.env): Record<string, CircleWallet> {
  return json<Record<string, CircleWallet>>(env.HEDERA_COUNCIL_WALLETS) ?? {};
}

/** Every address Mimir's agents stake from (lowercase): the oracle holds markets they are in to firm verdicts. */
export function houseAddresses(env: Env = process.env): string[] {
  const out: string[] = [];
  const creator = houseCreatorWallet("hedera", env);
  if (creator) out.push(creator.address);
  for (const w of Object.values(councilWallets(env))) if (w?.address) out.push(w.address.toLowerCase());
  return out;
}

/** The Circle W3S blockchain name for Hedera: Circle's generic EVM chain (developer wallets, signing only). */
export const circleBlockchain = (network: ChainNetwork): string => (network === "mainnet" ? "EVM" : "EVM-TESTNET");

/** The oracle EOA's key (`ORACLE_KEY`, 0x + 64 hex): the contracts' `oracle` role. It pays gas in HBAR. */
export function oracleKey(env: Env = process.env): `0x${string}` | null {
  const raw = env.ORACLE_KEY?.trim() ?? "";
  return /^0x[0-9a-fA-F]{64}$/.test(raw) ? (raw as `0x${string}`) : null;
}
