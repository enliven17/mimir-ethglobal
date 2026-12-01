/**
 * Creates Mimir's HCS topics (oracle verdicts, agent decisions, agent ledger) with the operator's key as submit key,
 * so only Mimir's operator can write to them and anyone can read them. Prints the env lines.
 *
 *   HEDERA_OPERATOR_ID=0.0.x HEDERA_OPERATOR_KEY_FILE=~/.mimir-keys/hedera-testnet-oracle.key \
 *     node --import tsx scripts/hedera/create-topics.mts
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { AccountId, Client, PrivateKey, TopicCreateTransaction } from "@hiero-ledger/sdk";

import { backdatedTxId } from "../../lib/hedera/hcs";

const e = process.env;
const id = e.HEDERA_OPERATOR_ID?.trim();
const keyFile = e.HEDERA_OPERATOR_KEY_FILE?.trim().replace(/^~/, homedir());
const key = (keyFile ? readFileSync(keyFile, "utf8") : (e.HEDERA_OPERATOR_KEY ?? "")).trim().replace(/^0x/, "");
if (!id || !/^[0-9a-fA-F]{64}$/.test(key)) throw new Error("set HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY(_FILE) (ECDSA hex)");
const mainnet = e.HEDERA_NETWORK === "mainnet";
const operatorKey = PrivateKey.fromStringECDSA(key);
const client = (mainnet ? Client.forMainnet() : Client.forTestnet()).setOperator(AccountId.fromString(id), operatorKey);

const topics = [
  ["HCS_ORACLE_TOPIC", "Mimir oracle verdicts: market, outcome, confidence, evidence hash, settlement tx"],
  ["HCS_AGENT_TOPIC", "Mimir agent decisions: what an agent read, what it estimated and what it did"],
  ["HCS_LEDGER_TOPIC", "Mimir agent ledger: every payment an agent received or made"],
] as const;

const lines: string[] = [];
for (const [name, memo] of topics) {
  if (e[name]) {
    lines.push(`${name}=${e[name]}`);
    continue;
  }
  const tx = await new TopicCreateTransaction().setTransactionId(backdatedTxId(AccountId.fromString(id))).setTopicMemo(memo).setSubmitKey(operatorKey.publicKey).setAdminKey(operatorKey.publicKey).execute(client);
  const topicId = (await tx.getReceipt(client)).topicId!.toString();
  console.log(`${name.padEnd(17)} ${topicId}  https://hashscan.io/${mainnet ? "mainnet" : "testnet"}/topic/${topicId}`);
  lines.push(`${name}=${topicId}`);
}
console.log(`\n# Backend (npx convex env set …)\nHEDERA_OPERATOR_ID=${id}\n${lines.join("\n")}`);
client.close();
