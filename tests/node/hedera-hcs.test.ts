import assert from "node:assert/strict";
import test from "node:test";

import { hcsPayload, hcsTopicId } from "../../lib/hedera/hcs";

test("payload carries the schema tag, kind and time", () => {
  const msg = JSON.parse(hcsPayload("verdict", { market: "pool-1", side: 1 }, Date.UTC(2026, 11, 3)));
  assert.deepEqual(msg, { v: 1, app: "mimir", kind: "verdict", at: "2026-12-03T00:00:00.000Z", market: "pool-1", side: 1 });
});

test("long strings are cut so the message stays within the size cap", () => {
  const text = hcsPayload("verdict", { summary: "x".repeat(10_000), side: 2 });
  assert.ok(Buffer.byteLength(text) <= 4096);
  assert.equal(JSON.parse(text).side, 2);
});

test("topic ids must look like 0.0.x; anything else turns HCS off", () => {
  assert.equal(hcsTopicId("oracle", { HCS_ORACLE_TOPIC: "0.0.11686320" }), "0.0.11686320");
  assert.equal(hcsTopicId("oracle", { HCS_ORACLE_TOPIC: "oops" }), null);
  assert.equal(hcsTopicId("agent", {}), null);
});
