import type { ReactNode } from "react";

import { pageMeta } from "@/lib/seo";
import { STAKE_TOKEN } from "@/lib/chains/registry";

export const metadata = pageMeta({
  path: "/arena/create",
  title: "Open a market · Mimir Markets",
  description: `Turn any claim into a prediction market: name the sides, the source and the deadline, stake from 0.1 ${STAKE_TOKEN}, and the AI oracle settles it.`,
});

export default function CreateLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
