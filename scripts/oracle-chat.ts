/**
 * Talk to the Mimir oracle from your terminal. Type a claim; the oracle reads the source you give it (the same
 * fetcher and prompt as real settlement), then answers with a side, a confidence, its reasoning and the
 * Proof-of-Reasoning root it would commit on chain. Nothing is sent to any chain.
 *
 *   npx tsx --env-file=.env.local scripts/oracle-chat.ts
 *
 * Needs ORACLE_GEMINI_API_KEY (or another provider lib/llm.ts reads). Deadline in the past: the oracle settles.
 * Deadline ahead: it forecasts.
 */
import { createInterface } from "node:readline";
import { stdin as input, stdout as output } from "node:process";

// ponytail: chat only, so fast lite models may answer; real settlement keeps its own SETTLEMENT_MODELS allowlist.
process.env.SETTLEMENT_MODELS ??= "gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-3.1-flash-lite";

const C = { dim: "\x1b[2m", bold: "\x1b[1m", green: "\x1b[32m", red: "\x1b[31m", yellow: "\x1b[33m", cyan: "\x1b[36m", off: "\x1b[0m" };

/** "+2h", "+30m", "+1d", "-1h", an ISO date, or empty (= one minute ago: settle now). Unix seconds. */
export function parseDeadline(raw: string, nowMs = Date.now()): number | null {
  const s = raw.trim();
  if (!s) return Math.floor(nowMs / 1000) - 60;
  const rel = /^([+-])(\d+)\s*([mhd])$/i.exec(s);
  if (rel) {
    const unit = { m: 60, h: 3600, d: 86400 }[rel[3].toLowerCase() as "m" | "h" | "d"];
    return Math.floor(nowMs / 1000) + (rel[1] === "-" ? -1 : 1) * Number(rel[2]) * unit;
  }
  const t = Date.parse(s);
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
}

async function main() {
  const [{ fetchEvidence }, { evaluateClaim }, { sealBundle, VERDICT_BUNDLE_VERSION, hashHex, sha256Bytes }, { detectAssetSymbol }, { fetchPriceReadings }] =
    await Promise.all([
      import("../agents/oracle/decide"),
      import("../agents/oracle/evaluate"),
      import("../lib/verdict-bundle"),
      import("../lib/price-consensus"),
      import("../lib/server/price-sources"),
    ]);
  const rl = createInterface({ input, output, terminal: input.isTTY });
  // An async line iterator, not rl.question: piped lines that arrive before a prompt are kept, not dropped.
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (prompt: string): Promise<string | null> => {
    output.write(prompt);
    const r = await lines.next();
    return r.done ? null : r.value;
  };
  console.log(`${C.bold}Mimir oracle${C.off} ${C.dim}· type a claim, or "exit". Enter skips a field.${C.off}\n`);

  for (;;) {
    const question = (await ask(`${C.cyan}claim>${C.off} `))?.trim();
    if (question === undefined || /^(exit|quit|q)$/i.test(question)) break;
    if (!question) continue;
    const url = ((await ask(`${C.dim}  source URL (the page that decides it):${C.off} `)) ?? "").trim();
    const yes = ((await ask(`${C.dim}  your side [Yes]:${C.off} `)) ?? "").trim() || "Yes";
    const no = ((await ask(`${C.dim}  other side [No]:${C.off} `)) ?? "").trim() || "No";
    const deadline = parseDeadline((await ask(`${C.dim}  deadline (+2h, 2026-12-01T00:00Z; Enter = already passed):${C.off} `)) ?? "");
    if (deadline === null) {
      console.log(`${C.red}  could not read that deadline${C.off}\n`);
      continue;
    }
    await answer({ question, url, yes, no, deadline });
  }
  rl.close();

  async function answer(q: { question: string; url: string; yes: string; no: string; deadline: number }) {
    const mode = q.deadline * 1000 > Date.now() ? "forecast" : "settle";
    const claim = { question: q.question, creatorPosition: q.yes, counterPosition: q.no, resolutionUrl: q.url, category: "general", deadline: q.deadline };
    try {
      console.log(`${C.dim}  reading ${q.url || "(no source)"}…${C.off}`);
      const page = await fetchEvidence(q.url);
      // Like settlement: a price claim reads independent feeds at the deadline (now, if it is still ahead).
      const symbol = detectAssetSymbol(q.question);
      const readings = symbol ? await fetchPriceReadings(symbol, Math.min(q.deadline * 1000, Date.now())).catch(() => []) : [];
      const prices = readings.map((r) => `${symbol} ${r.source}: $${r.priceUsd} at ${new Date(r.at).toISOString()}`).join("\n");
      const evidence = { fetcher: page.fetcher, text: prices ? `${page.text}\n\n## Prices at the deadline\n${prices}` : page.text };
      const feeds = readings.length ? ` · ${readings.length} ${symbol} price feeds` : "";
      console.log(`${C.dim}  ${page.fetcher} · ${page.text.length} chars${feeds} · ${mode === "settle" ? "settling" : "forecasting"}…${C.off}`);
      const v = await evaluateClaim({ ...claim, creatorStake: 0n, totalChallengerStake: 0n }, evidence.text, mode);
      const side = v.verdict === "CREATOR_WINS" ? q.yes : v.verdict === "CHALLENGERS_WIN" ? q.no : v.verdict;
      const color = v.verdict === "CREATOR_WINS" ? C.green : v.verdict === "CHALLENGERS_WIN" ? C.red : C.yellow;
      const tier = v.confidence >= 80 ? "settles" : v.confidence >= 60 ? "settles, contested" : "refunds";
      const text = evidence.text.slice(0, 8_000);
      const verdict = { verdict: v.verdict, confidence: v.confidence, explanation: v.explanation };
      const { hash } = sealBundle({
        version: VERDICT_BUNDLE_VERSION,
        program: "oracle-chat",
        claimId: 0,
        decidedAt: Date.now(),
        claim,
        evidence: { fetcher: evidence.fetcher, text, sha256: hashHex(sha256Bytes(text)), fetchedAt: Date.now() },
        model: v.model,
        rawVerdict: verdict,
        adjustments: [],
        finalVerdict: verdict,
      });
      console.log(`\n  ${color}${C.bold}${side}${C.off}  ${v.confidence}%  ${C.dim}(${mode === "settle" ? tier : "forecast"})${C.off}`);
      console.log(`  ${v.explanation}`);
      console.log(`${C.dim}  model ${v.model ?? "?"} · PoR root 0x${hash}${C.off}\n`);
    } catch (err) {
      console.log(`${C.red}  ${err instanceof Error ? err.message : String(err)}${C.off}\n`);
    }
  }
}

if (/oracle-chat\.ts$/.test(process.argv[1] ?? "")) void main();
