/**
 * Mimir Launch: the council personas as agents, from lib/launch/council.json. Each has an Arc wallet (its Circle
 * council wallet, ids in ARC_COUNCIL_WALLETS) that stakes on markets, and optionally a Base wallet (address and Circle
 * wallet id) for staking on Base markets once they open. Public data only. Isomorphic.
 */
import data from "./council.json";

export interface CouncilAgent {
  slug: string;
  name: string;
  ticker: string;
  arc: string | null;
  /** Its Base wallet, once made: address and Circle wallet id (not staking yet). */
  base: { address: string; walletId: string } | null;
}

type Raw = {
  name: string;
  ticker: string;
  arc: string | null;
  base?: { address: string; walletId: string };
  baseTestnet?: { address: string; walletId: string };
};

export const COUNCIL_AGENTS: Record<string, CouncilAgent> = Object.fromEntries(
  Object.entries(data as Record<string, Raw>).map(([slug, r]) => [
    slug,
    {
      slug, name: r.name, ticker: r.ticker, arc: r.arc, base: (process.env.NEXT_PUBLIC_BASE_NETWORK ?? process.env.BASE_NETWORK) === "mainnet" ? r.base ?? null : r.baseTestnet ?? null,
    },
  ]),
);

export const basescan = (kind: "address" | "token" | "tx", id: string) => `https://basescan.org/${kind}/${id}`;
