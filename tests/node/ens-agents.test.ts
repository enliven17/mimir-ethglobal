import assert from "node:assert/strict";
import test from "node:test";

import { agentName, agentVerified, evmCoinType } from "../../lib/ens/agents";

test("a label becomes a subname of the fleet's parent; full names are kept", () => {
  assert.equal(agentName("trader"), "trader.mimirmarkets.eth");
  assert.equal(agentName("bot.example.eth"), "bot.example.eth");
});

test("ENSIP-11 coin type for Hedera testnet", () => {
  assert.equal(evmCoinType(296), 2147483944);
});

test("an agent is verified only when its name resolves to the expected address", () => {
  const agent = { name: "trader.mimirmarkets.eth", address: "0xB0dda1301ea21e9776B2660203beb7363025753b", hederaAddress: null, records: {} } as const;
  assert.equal(agentVerified(agent, "0xb0dda1301ea21e9776b2660203beb7363025753b"), true);
  assert.equal(agentVerified(agent, "0x966fD0D8550F3c4D778be2d7A5f164ECb3a5DfA4"), false);
  assert.equal(agentVerified(null, "0xb0dd"), false);
});
