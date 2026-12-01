/**
 * Grants Mimir's agents a standing stake-token allowance to the market contracts with Hedera's native
 * AccountAllowanceApproveTransaction. Same allowance the ERC-20 facade's approve() sets, at a fixed HTS fee instead of
 * the ~1M gas an EVM approve of an HTS token costs; after it, every stake is a single contract call.
 *
 *   AGENT_KEY_SEED_FILE=~/.mimir-keys/agent-seed.key MIMIR_USDC_TOKEN_ID=0.0.x \
 *   MIMIR_POOL_ADDRESS=0x… MIMIR_V3_ADDRESS=0x… node --import tsx scripts/hedera/approve-agents.mts [slug …]
 *
 * Without slugs: every council persona and the creator (lib/launch/council.json, the creator wallet).
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { AccountAllowanceApproveTransaction, AccountId, Client, Hbar, PrivateKey, TokenId } from "@hiero-ledger/sdk";

import { COUNCIL_PERSONAS } from "../../agents/council/personas";
import { backdatedTxId } from "../../lib/hedera/hcs";
import { agentPrivateKey } from "../../lib/server/agent-keys";

const e = process.env;
const seed = readFileSync((e.AGENT_KEY_SEED_FILE?.trim() || "~/.mimir-keys/agent-seed.key").replace(/^~/, homedir()), "utf8").trim();
const token = TokenId.fromString(e.MIMIR_USDC_TOKEN_ID?.trim() ?? "");
const mirrorBase = "https://testnet.mirrornode.hedera.com/api/v1";
// Spenders by contract id (0.0.x): the mirror node maps each market contract's EVM address to its Hedera id.
const spenders: string[] = [];
for (const a of [e.MIMIR_POOL_ADDRESS, e.MIMIR_V3_ADDRESS].map((x) => x?.trim()).filter(Boolean)) {
  const c = (await (await fetch(`${mirrorBase}/contracts/${a}`)).json()) as { contract_id?: string };
  if (!c.contract_id) throw new Error(`no Hedera contract at ${a}`);
  spenders.push(c.contract_id);
}
if (!spenders.length) throw new Error("set MIMIR_POOL_ADDRESS (and MIMIR_V3_ADDRESS)");
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : [...COUNCIL_PERSONAS.map((p) => p.slug), "creator"];
/** 1,000,000 tokens (6 decimals): what lib/chains/calls.ts STANDING_ALLOWANCE_WEI approves. */
const AMOUNT = 1_000_000n * 1_000_000n;

const mirror = "https://testnet.mirrornode.hedera.com/api/v1";
for (const slug of slugs) {
  const key = PrivateKey.fromStringECDSA(agentPrivateKey(slug, seed).slice(2));
  const evm = `0x${key.publicKey.toEvmAddress()}`;
  const acct = (await (await fetch(`${mirror}/accounts/${evm}`)).json()) as { account?: string };
  if (!acct.account) {
    console.log(`${slug.padEnd(14)} no Hedera account yet (fund it with HBAR first)`);
    continue;
  }
  const owner = AccountId.fromString(acct.account);
  const client = Client.forTestnet().setOperator(owner, key);
  // A capped fee: the default 2 HBAR cap would be refused for an agent holding less than that.
  const tx = new AccountAllowanceApproveTransaction().setTransactionId(backdatedTxId(owner)).setMaxTransactionFee(new Hbar(1.4));
  for (const s of spenders) tx.approveTokenAllowance(token, owner, AccountId.fromString(s), Number(AMOUNT));
  const res = await tx.execute(client);
  const receipt = await res.getReceipt(client);
  console.log(`${slug.padEnd(14)} ${acct.account} ${receipt.status} ${res.transactionId}`);
  client.close();
}
