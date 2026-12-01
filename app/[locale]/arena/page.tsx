"use client";

/**
 * /arena: the market feed on Hedera (components/market/arena/MarketArena.tsx), live from the Convex index. Without the Hedera
 * contracts and Convex configured (docs/CHAINS.md) there is nothing to show.
 */
import { useTranslations } from "next-intl";

import MarketArena from "@/components/market/arena/MarketArena";
import PullToRefresh from "@/components/app/PullToRefresh";
import { arcArenaEnabled } from "@/components/market/arena/enabled";
import EmptyState from "@/components/ui/EmptyState";

export default function ArenaPage() {
  const t = useTranslations("arena.feed");
  return arcArenaEnabled ? (
    <PullToRefresh>
      <MarketArena />
    </PullToRefresh>
  ) : (
    <EmptyState>{t("offline")}</EmptyState>
  );
}
