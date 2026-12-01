/**
 * Market URLs. /arena/hedera/<kind>/<id> is the market page. Pure.
 */
import type { MarketChainId } from "./registry";

export const marketPath = (chain: MarketChainId | null | undefined, kind: "vs" | "pool", id: number | string) => `/arena/${chain ?? "hedera"}/${kind}/${id}`;

/** "pool-3" for share links and cards (every market is on Hedera). */
export const marketRef = (_chain: MarketChainId | null | undefined, kind: "vs" | "pool", id: number) => `${kind}-${id}`;
