/**
 * Hedera Consensus Service: Mimir's public audit trail. Every decision that moves money (an oracle verdict, an agent's
 * trade, an agent's revenue or cost) is also submitted as a JSON message to an HCS topic, so anyone can replay the
 * log in consensus order from a mirror node without trusting Mimir's database.
 *
 *   HEDERA_OPERATOR_ID   0.0.x account that pays HCS fees (the oracle's account)
 *   HEDERA_OPERATOR_KEY  its ECDSA private key, 0x + 64 hex
 *   HCS_ORACLE_TOPIC     oracle verdicts          (scripts/hedera/create-topics.mts creates the topics)
 *   HCS_AGENT_TOPIC      agent decisions (News Trader)
 *   HCS_LEDGER_TOPIC     agent revenue and cost ledger
 *
 * Node only (gRPC). Imported with relative paths by Convex "use node" actions.
 */
import { AccountId, Client, PrivateKey, Timestamp, TopicId, TopicMessageSubmitTransaction, TransactionId } from "@hiero-ledger/sdk";

export type HcsTopic = "oracle" | "agent" | "ledger";

const TOPIC_ENV: Record<HcsTopic, string> = { oracle: "HCS_ORACLE_TOPIC", agent: "HCS_AGENT_TOPIC", ledger: "HCS_LEDGER_TOPIC" };
/** HCS accepts up to 20 chunks of 1 KB; Mimir's messages stay well under one chunk's worth after trimming. */
const MAX_MESSAGE_BYTES = 4096;

export interface HcsReceipt {
  topicId: string;
  sequence: number;
}

let client: Client | null = null;

function hcsClient(env: Record<string, string | undefined>): Client | null {
  if (client) return client;
  const id = env.HEDERA_OPERATOR_ID?.trim();
  const key = env.HEDERA_OPERATOR_KEY?.trim();
  if (!id || !key) return null;
  const c = env.HEDERA_NETWORK?.trim() === "mainnet" ? Client.forMainnet() : Client.forTestnet();
  c.setOperator(AccountId.fromString(id), PrivateKey.fromStringECDSA(key.replace(/^0x/, "")));
  client = c;
  return c;
}

/**
 * A transaction id whose valid start is 30 s in the past: a node refuses a start ahead of its own clock
 * (INVALID_TRANSACTION_START), and servers drift by a few seconds; Hedera accepts starts up to 180 s old.
 */
export function backdatedTxId(account: AccountId): TransactionId {
  return TransactionId.withValidStart(account, Timestamp.fromDate(new Date(Date.now() - 30_000)));
}

/** The topic id configured for `topic`, or null when HCS is not set up on this deployment. */
export function hcsTopicId(topic: HcsTopic, env: Record<string, string | undefined> = process.env): string | null {
  const v = env[TOPIC_ENV[topic]]?.trim();
  return v && /^\d+\.\d+\.\d+$/.test(v) ? v : null;
}

/** Serialises a message with its schema tag and time, trimmed to fit (long strings are cut, never the structure). */
export function hcsPayload(kind: string, body: Record<string, unknown>, now = Date.now()): string {
  const msg = { v: 1, app: "mimir", kind, at: new Date(now).toISOString(), ...body };
  let text = JSON.stringify(msg);
  if (Buffer.byteLength(text) <= MAX_MESSAGE_BYTES) return text;
  const cut = Object.fromEntries(Object.entries(msg).map(([k, v]) => [k, typeof v === "string" && v.length > 280 ? `${v.slice(0, 280)}…` : v]));
  text = JSON.stringify(cut);
  return Buffer.byteLength(text) <= MAX_MESSAGE_BYTES ? text : JSON.stringify({ v: 1, app: "mimir", kind, at: msg.at, truncated: true });
}

/**
 * Submits one message and waits for consensus. Returns null when HCS is not configured; throws on a failed submit so
 * the caller decides (every caller treats the audit trail as best effort: it never blocks a settlement or a trade).
 */
export async function submitHcs(topic: HcsTopic, kind: string, body: Record<string, unknown>, env: Record<string, string | undefined> = process.env): Promise<HcsReceipt | null> {
  const topicId = hcsTopicId(topic, env);
  const c = hcsClient(env);
  if (!topicId || !c) return null;
  const tx = await new TopicMessageSubmitTransaction({ topicId: TopicId.fromString(topicId), message: hcsPayload(kind, body) })
    .setTransactionId(backdatedTxId(c.operatorAccountId!))
    .execute(c);
  const receipt = await tx.getReceipt(c);
  return { topicId, sequence: Number(receipt.topicSequenceNumber ?? 0) };
}

/** HashScan page of a topic (messages listed in consensus order). */
export const hcsTopicUrl = (topicId: string, network: "testnet" | "mainnet" = "testnet") => `https://hashscan.io/${network}/topic/${topicId}`;
