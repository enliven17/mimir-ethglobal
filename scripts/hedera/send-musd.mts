/**
 * Sends mUSD from the treasury to Hedera accounts: funding the agents (News Trader, oracle, council wallets) on testnet.
 * Accounts are ids (0.0.x) or EVM addresses; an EVM-alias account auto-associates with the token on receipt.
 *
 *   HEDERA_TREASURY_ID=0.0.x HEDERA_TREASURY_KEY_FILE=~/.mimir-keys/hedera-testnet-deployer.key MIMIR_USDC_TOKEN_ID=0.0.x \
 *     node --import tsx scripts/hedera/send-musd.mts 0.0.11685922:2000 0x…:100
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { AccountId, Client, PrivateKey, TokenId, TransferTransaction } from "@hiero-ledger/sdk";

import { backdatedTxId } from "../../lib/hedera/hcs";

const e = process.env;
const id = e.HEDERA_TREASURY_ID?.trim();
const keyFile = e.HEDERA_TREASURY_KEY_FILE?.trim().replace(/^~/, homedir());
const key = (keyFile ? readFileSync(keyFile, "utf8") : (e.HEDERA_TREASURY_KEY ?? "")).trim().replace(/^0x/, "");
const token = e.MIMIR_USDC_TOKEN_ID?.trim();
if (!id || !/^[0-9a-fA-F]{64}$/.test(key) || !token) throw new Error("set HEDERA_TREASURY_ID, HEDERA_TREASURY_KEY(_FILE) and MIMIR_USDC_TOKEN_ID");

const payouts = process.argv.slice(2).map((arg) => {
  const m = /^(0\.0\.\d+|0x[0-9a-fA-F]{40}):(\d+(?:\.\d{1,6})?)$/.exec(arg);
  if (!m) throw new Error(`"${arg}" is not account:amount`);
  const [whole, frac = ""] = m[2].split(".");
  return { to: m[1].startsWith("0x") ? AccountId.fromEvmAddress(0, 0, m[1]) : AccountId.fromString(m[1]), label: m[1], units: Number(whole) * 1e6 + Number(frac.padEnd(6, "0")) };
});
if (!payouts.length) throw new Error("nothing to send: pass account:amount pairs");

const treasury = AccountId.fromString(id);
const client = Client.forTestnet().setOperator(treasury, PrivateKey.fromStringECDSA(key));
const tokenId = TokenId.fromString(token);
// Hedera caps a transfer at 10 token account changes: 9 recipients plus the treasury per transaction.
for (let i = 0; i < payouts.length; i += 9) {
  const batch = payouts.slice(i, i + 9);
  const tx = new TransferTransaction().setTransactionId(backdatedTxId(treasury));
  let total = 0;
  for (const p of batch) {
    tx.addTokenTransfer(tokenId, p.to, p.units);
    total += p.units;
  }
  tx.addTokenTransfer(tokenId, treasury, -total);
  const res = await tx.execute(client);
  const receipt = await res.getReceipt(client);
  console.log(`${receipt.status} ${res.transactionId}`);
  for (const p of batch) console.log(`  ${p.label} +${p.units / 1e6}`);
}
client.close();
