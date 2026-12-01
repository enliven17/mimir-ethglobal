/**
 * The x402 ledger as the /revenue page shows it, read back from the HCS ledger topic (lib/hedera/hcs.ts): every paid
 * call Mimir's agents sold (`x402-sale`, written by lib/x402/hedera-server.ts) and bought (`x402-purchase`, by
 * lib/x402/hedera-client.ts), in consensus order. Nothing here comes from Mimir's own database, so anyone can recompute
 * it from a mirror node. Pure (tests/node/x402-ledger.test.ts) apart from `readLedger`.
 */

export interface LedgerEntry {
  kind: "sale" | "purchase";
  /** HCS sequence number of the message. */
  sequence: number;
  /** Unix ms, consensus time. */
  at: number;
  resource: string | null;
  payTo: string | null;
  payer: string | null;
  /** Token units (6 decimals); null when the message did not carry it. */
  units: number | null;
  asset: string | null;
  /** The Hedera transaction that moved the money ("0.0.x@sec.nanos"). */
  tx: string | null;
  url: string | null;
}

export interface LedgerSummary {
  sales: number;
  /** Tokens earned across sales. */
  earned: number;
  purchases: number;
  /** Tokens spent across purchases whose amount is known (a purchase from our own seller borrows the sale's). */
  spent: number;
  uniquePayers: number;
  bySeller: Array<{ account: string; calls: number; amount: number }>;
  byResource: Array<{ resource: string; calls: number; amount: number }>;
  recent: LedgerEntry[];
}

interface MirrorMessage {
  sequence_number: number;
  consensus_timestamp: string;
  message: string;
}

const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** One mirror-node message as a ledger entry; null for anything that is not an x402 sale or purchase. */
export function parseLedgerMessage(m: MirrorMessage): LedgerEntry | null {
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(Buffer.from(m.message, "base64").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (body.app !== "mimir" || (body.kind !== "x402-sale" && body.kind !== "x402-purchase")) return null;
  const units = Number(body.amount);
  return {
    kind: body.kind === "x402-sale" ? "sale" : "purchase",
    sequence: m.sequence_number,
    at: Math.round(Number(m.consensus_timestamp) * 1000),
    resource: str(body.resource),
    payTo: str(body.payTo),
    payer: str(body.payer),
    units: Number.isFinite(units) && body.amount !== undefined && body.amount !== null ? units : null,
    asset: str(body.asset),
    tx: str(body.tx),
    url: str(body.url),
  };
}

function tally(rows: LedgerEntry[], key: (e: LedgerEntry) => string | null) {
  const map = new Map<string, { calls: number; amount: number }>();
  for (const e of rows) {
    const k = key(e);
    if (!k) continue;
    const t = map.get(k) ?? { calls: 0, amount: 0 };
    map.set(k, { calls: t.calls + 1, amount: t.amount + (e.units ?? 0) / 1e6 });
  }
  return [...map].map(([k, t]) => ({ k, ...t })).sort((a, b) => b.amount - a.amount || b.calls - a.calls);
}

export function summarizeLedger(entries: LedgerEntry[], recent = 25): LedgerSummary {
  const sales = entries.filter((e) => e.kind === "sale");
  const purchases = entries.filter((e) => e.kind === "purchase");
  // A purchase from one of our own sellers carries no amount; the sale with the same transaction does,
  // and names who was paid and for what, so the purchase row borrows those too.
  const saleByTx = new Map(sales.filter((s) => s.tx).map((s) => [s.tx!, s]));
  const priced = purchases.map((p) => {
    const sale = p.tx ? saleByTx.get(p.tx) : undefined;
    return sale ? { ...p, units: p.units ?? sale.units, payTo: p.payTo ?? sale.payTo, resource: p.resource ?? sale.resource, asset: p.asset ?? sale.asset } : p;
  });
  const sum = (rows: LedgerEntry[]) => rows.reduce((s, e) => s + (e.units ?? 0), 0) / 1e6;
  return {
    sales: sales.length,
    earned: sum(sales),
    purchases: priced.length,
    spent: sum(priced),
    uniquePayers: new Set(sales.map((s) => s.payer).filter(Boolean)).size,
    bySeller: tally(sales, (e) => e.payTo).map(({ k, calls, amount }) => ({ account: k, calls, amount })),
    byResource: tally(sales, (e) => e.resource).map(({ k, calls, amount }) => ({ resource: k, calls, amount })),
    recent: [...sales, ...priced].sort((a, b) => b.sequence - a.sequence).slice(0, recent),
  };
}

/** HashScan link for a Hedera transaction id ("0.0.7162784@1796.123" → …/transaction/0.0.7162784-1796-123). */
export function hashscanTx(tx: string, network: "testnet" | "mainnet"): string {
  const m = /^(\d+\.\d+\.\d+)@(\d+)\.(\d+)$/.exec(tx);
  return `https://hashscan.io/${network}/transaction/${m ? `${m[1]}-${m[2]}-${m[3]}` : tx}`;
}

/** Every message on the ledger topic, newest pages first, up to `max`. Server side (mirror node REST). */
export async function readLedger(topicId: string, network: "testnet" | "mainnet", max = 2000): Promise<LedgerEntry[]> {
  const base = `https://${network}.mirrornode.hedera.com`;
  let next: string | null = `/api/v1/topics/${topicId}/messages?limit=100&order=desc`;
  const out: LedgerEntry[] = [];
  let seen = 0;
  while (next && seen < max) {
    const res = await fetch(`${base}${next}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`mirror node ${res.status}`);
    const page = (await res.json()) as { messages: MirrorMessage[]; links?: { next?: string | null } };
    seen += page.messages.length;
    for (const m of page.messages) {
      const e = parseLedgerMessage(m);
      if (e) out.push(e);
    }
    next = page.links?.next ?? null;
  }
  return out;
}
