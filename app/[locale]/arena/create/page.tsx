"use client";

/** /arena/create: open a market on Hedera (MarketCreateForm), once its contracts and Convex are configured. */
import MarketCreateForm from "@/components/market/arena/MarketCreateForm";
import { arcArenaEnabled } from "@/components/market/arena/enabled";

export default function CreateClaimPage() {
  return arcArenaEnabled ? <MarketCreateForm /> : <p className="m-0 py-10 text-center text-[14px] text-muted">Markets are not configured on this site yet.</p>;
}
