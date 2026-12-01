import assert from "node:assert/strict";
import test from "node:test";

import { councilSignal, parseMarketRef } from "../../lib/x402/council-signal";

const op = (lean: number, confidence: number, at = 1) => ({ slug: `p${lean}${confidence}`, lean, confidence, text: "", at });

test("no opinions, no signal", () => {
  assert.deepEqual(councilSignal([]), { probabilityA: null, agreement: null, voices: 0, opinions: [] });
});

test("confident voices on A pull the probability toward A", () => {
  const s = councilSignal([op(1, 90), op(1, 70), op(2, 60)]);
  assert.ok(s.probabilityA! > 0.6, String(s.probabilityA));
  assert.equal(s.voices, 3);
  assert.equal(s.agreement, 0.67);
});

test("a coin-flip read barely moves the signal", () => {
  const s = councilSignal([op(2, 95), op(1, 50)]);
  assert.ok(s.probabilityA! < 0.15, String(s.probabilityA));
});

test("market refs are kind-id", () => {
  assert.deepEqual(parseMarketRef("pool-12"), { kind: "pool", marketId: 12 });
  assert.equal(parseMarketRef("pool-x"), null);
  assert.equal(parseMarketRef(null), null);
});
