/**
 * Mimir Launch: the council personas as agents, from lib/launch/council.json. Each has a Hedera wallet (its Circle
 * council wallet, ids in HEDERA_COUNCIL_WALLETS; scripts/hedera/council-wallets.ts prints the addresses) that stakes on
 * markets: `hedera` in the JSON, null until it is made. Public data only. Isomorphic.
 */
import data from "./council.json";

export interface CouncilAgent {
  slug: string;
  name: string;
  ticker: string;
  /** Its Hedera wallet address, once made. */
  wallet: string | null;
}

type Raw = {
  name: string;
  ticker: string;
  hedera?: string;
};

export const COUNCIL_AGENTS: Record<string, CouncilAgent> = Object.fromEntries(
  Object.entries(data as Record<string, Raw>).map(([slug, r]) => [
    slug,
    {
      slug, name: r.name, ticker: r.ticker, wallet: r.hedera ?? null,
    },
  ]),
);

