// The News Trader's records (convex/trader.ts): decisions, what it spent today and what is waiting for approval.
import { v } from "convex/values";

import { internalMutation, internalQuery, query } from "./_generated/server";
import schema from "./schema";

const DAY_MS = 86_400_000;
const SENT = new Set(["stake", "approved"]);

/** Markets the trader decided on recently (any action), so a tick spends its LLM calls on new ones. */
export const recentlyDecided = internalQuery({
  args: { since: v.number() },
  handler: async (ctx, { since }) => {
    const rows = await ctx.db.query("traderDecisions").withIndex("by_at", (q) => q.gte("at", since)).take(2000);
    return rows.map((r) => `${r.kind}:${r.marketId}`);
  },
});

/** Markets the trader already holds (a stake was sent): never stacked a second time. */
export const heldMarkets = internalQuery({
  args: {},
  handler: async (ctx) => {
    const out: string[] = [];
    for (const action of SENT) {
      for (const r of await ctx.db.query("traderDecisions").withIndex("by_action", (q) => q.eq("action", action)).take(2000)) out.push(`${r.kind}:${r.marketId}`);
    }
    return out;
  },
});

/** USDC sent since UTC midnight (the daily guardrail). */
export const spentToday = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const midnight = Math.floor(now / DAY_MS) * DAY_MS;
    let total = 0;
    for (const action of SENT) {
      const rows = await ctx.db.query("traderDecisions").withIndex("by_action", (q) => q.eq("action", action).gte("at", midnight)).take(500);
      for (const r of rows) total += r.stakeUsd ?? 0;
    }
    return total;
  },
});

export const record = internalMutation({
  args: schema.tables.traderDecisions.validator,
  handler: async (ctx, row) => ctx.db.insert("traderDecisions", row),
});

export const get = internalQuery({
  args: { id: v.id("traderDecisions") },
  handler: async (ctx, { id }) => ctx.db.get(id),
});

/** A proposal's outcome after review: approved (with its tx), rejected or failed. */
export const settleProposal = internalMutation({
  args: { id: v.id("traderDecisions"), action: v.string(), txHash: v.optional(v.string()), reason: v.optional(v.string()) },
  handler: async (ctx, { id, action, txHash, reason }) => {
    const row = await ctx.db.get(id);
    if (!row || row.action !== "propose") throw new Error("not a pending proposal");
    await ctx.db.patch(id, { action, ...(txHash ? { txHash } : {}), ...(reason ? { reason: `${row.reason} · ${reason}` } : {}) });
  },
});

/** The public feed for the trader page: newest decisions first. */
export const feed = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => ctx.db.query("traderDecisions").withIndex("by_at").order("desc").take(Math.min(limit ?? 50, 200)),
});
