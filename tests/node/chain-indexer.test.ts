import assert from "node:assert/strict";
import test from "node:test";
import { encodeAbiParameters, encodeEventTopics, parseEventLogs, type Hex, type Log } from "viem";

import { eventRow, POOL_ABI, V3_ABI, type DecodedLog } from "../../lib/chains/indexer";

const USER = "0x00000000000000000000000000000000000000AA";
const BASE = { id: "base" as const, usdc: { decimals: 6 as const } };
const ARC = { id: "arc" as const, usdc: { decimals: 18 as const } };

/** A raw log as an RPC returns it, decoded the way convex/arcSync.ts decodes it. */
function decode(abi: typeof POOL_ABI | typeof V3_ABI, eventName: string, args: Record<string, unknown>, data: Hex): DecodedLog {
  const topics = encodeEventTopics({ abi, eventName, args } as Parameters<typeof encodeEventTopics>[0]);
  const raw = {
    address: "0x0000000000000000000000000000000000000004",
    topics,
    data,
    blockNumber: 10n,
    blockHash: `0x${"0".repeat(64)}`,
    transactionHash: `0x${"ab".repeat(32)}`,
    transactionIndex: 0,
    logIndex: 3,
    removed: false,
  } as unknown as Log;
  return parseEventLogs({ abi, logs: [raw], strict: false })[0] as unknown as DecodedLog;
}

test("indexer: a Base Staked log (6 dp) becomes an 18-dp row tagged base", () => {
  const log = decode(POOL_ABI, "Staked", { id: 7n, user: USER }, encodeAbiParameters([{ type: "uint8" }, { type: "uint256" }], [2, 1_500_000n]));
  const row = eventRow(BASE, "pool", log);
  assert.equal(row.chain, "base");
  assert.equal(row.marketId, 7);
  assert.equal(row.name, "Staked");
  assert.equal(row.user, USER.toLowerCase());
  assert.equal(row.side, 2);
  assert.equal(row.amount, "1500000000000000000");
});

test("indexer: the same log on Arc is already 18 dp; a Base bond and a fee scale too; a veto has no user", () => {
  const log = decode(POOL_ABI, "Staked", { id: 7n, user: USER }, encodeAbiParameters([{ type: "uint8" }, { type: "uint256" }], [1, 1_500_000_000_000_000_000n]));
  assert.equal(eventRow(ARC, "pool", log).amount, "1500000000000000000");
  const bond = decode(V3_ABI, "ResolutionDisputed", { id: 2n, disputer: USER }, encodeAbiParameters([{ type: "uint256" }], [2_000_000n]));
  assert.equal(eventRow(BASE, "vs", bond).amount, "2000000000000000000");
  const fee = decode(POOL_ABI, "FeeAccrued", { id: 2n, recipient: USER }, encodeAbiParameters([{ type: "uint256" }], [7_500n]));
  assert.equal(eventRow(BASE, "pool", fee).amount, "7500000000000000");
  const veto = decode(V3_ABI, "ResolutionDisputed", { id: 2n, disputer: "0x0000000000000000000000000000000000000000" }, encodeAbiParameters([{ type: "uint256" }], [0n]));
  const v = eventRow(BASE, "vs", veto);
  assert.equal(v.name, "ResolutionVetoed");
  assert.equal(v.user, undefined);
});
