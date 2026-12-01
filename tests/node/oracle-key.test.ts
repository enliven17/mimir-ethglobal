import assert from "node:assert/strict";
import test from "node:test";

import { oracleKey } from "../../lib/chains/house";

const KEY_A = `0x${"1".repeat(64)}` as const;

test("oracle key: ORACLE_KEY, 0x + 64 hex, or nothing", () => {
  assert.equal(oracleKey({ ORACLE_KEY: KEY_A }), KEY_A);
  assert.equal(oracleKey({ ORACLE_KEY: ` ${KEY_A} ` }), KEY_A);
  assert.equal(oracleKey({ ORACLE_KEY: "0x12" }), null);
  assert.equal(oracleKey({}), null);
});
