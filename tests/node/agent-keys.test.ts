import assert from "node:assert/strict";
import test from "node:test";

import { agentAccount, agentPrivateKey, isLocalWallet, localWalletAccount } from "../../lib/server/agent-keys";

const SEED = "0x" + "11".repeat(32);

test("each agent gets its own stable key from one seed", () => {
  const a = agentPrivateKey("optimist", SEED);
  assert.equal(a, agentPrivateKey("optimist", SEED));
  assert.notEqual(a, agentPrivateKey("pessimist", SEED));
  assert.notEqual(a, agentPrivateKey("optimist", "0x" + "22".repeat(32)));
});

test("local wallet ids resolve to the slug's account", () => {
  assert.equal(isLocalWallet("local:creator"), true);
  assert.equal(isLocalWallet("4f1c-circle-id"), false);
  assert.equal(localWalletAccount("local:creator", SEED).address, agentAccount("creator", SEED).address);
});

test("no seed or a malformed slug refuses to derive a key", () => {
  assert.throws(() => agentPrivateKey("optimist", undefined), /AGENT_KEY_SEED/);
  assert.throws(() => agentPrivateKey("../x", SEED), /bad agent slug/);
});
