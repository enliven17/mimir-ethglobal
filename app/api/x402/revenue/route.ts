/**
 * GET /api/x402/revenue — what Mimir's agents earned and spent over x402, read from the HCS ledger topic on a mirror
 * node (lib/x402/ledger.ts). Powers /revenue. Edge-cached for 10 s: the page polls, and the mirror node is the record.
 */
import { NextResponse } from "next/server";

import { hcsTopicId } from "@/lib/hedera/hcs";
import { marketChain } from "@/lib/chains/registry";
import { readLedger, summarizeLedger } from "@/lib/x402/ledger";

export const dynamic = "force-dynamic";

export async function GET() {
  const topic = hcsTopicId("ledger") ?? process.env.NEXT_PUBLIC_HCS_LEDGER_TOPIC?.trim() ?? null;
  if (!topic) return NextResponse.json({ success: false, error: "no ledger topic on this deployment" }, { status: 503 });
  const chain = marketChain();
  try {
    const summary = summarizeLedger(await readLedger(topic, chain.network));
    return NextResponse.json(
      { success: true, data: { ...summary, topic, network: chain.network, token: chain.usdc.symbol } },
      { headers: { "cache-control": "s-maxage=10, stale-while-revalidate=30" } },
    );
  } catch (err) {
    console.error("[x402 revenue]", err instanceof Error ? err.message : err);
    return NextResponse.json({ success: false, error: "the mirror node did not answer" }, { status: 502 });
  }
}
