import assert from "node:assert/strict";
import test from "node:test";

import { agentName, evmCoinType } from "../../lib/ens/agents";

test("a label becomes a subname of the fleet's parent; full names are kept", () => {
  assert.equal(agentName("trader"), "trader.mimirmarkets.eth");
  assert.equal(agentName("bot.example.eth"), "bot.example.eth");
});

test("ENSIP-11 coin type for Hedera testnet", () => {
  assert.equal(evmCoinType(296), 2147483944);
});
