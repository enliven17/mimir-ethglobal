/**
 * The council's wallets on Hedera: Circle developer-controlled wallets on EVM-TESTNET (EVM on mainnet). Circle only
 * signs there (lib/server/circle-sign.ts); Mimir funds each wallet with USDC and a little HBAR for gas by hand.
 *   1. read HEDERA_COUNCIL_WALLETS (slug → {id, address})
 *   2. create a wallet for every active persona still without one
 *   3. list each with its USDC and HBAR, and write HEDERA_COUNCIL_WALLETS to .env.local; set it in Convex with
 *        npx convex env set HEDERA_COUNCIL_WALLETS "$(grep ^HEDERA_COUNCIL_WALLETS= .env.local | cut -d= -f2-)"
 * Idempotent: rerun it any time. Prints addresses and balances only.
 *   npx tsx --env-file=.env.local scripts/hedera/council-wallets.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { formatEther } from "viem";

import { activePersonas } from "../../agents/council/personas";
import { createWallets, type CouncilWallets } from "../../lib/server/circle-w3s";
import { indexToUsd } from "../../lib/chains/amounts";
import { gasBalanceWei, usdcBalanceWei } from "../../lib/chains/client";
import { circleBlockchain } from "../../lib/chains/house";
import { MARKET_CHAINS } from "../../lib/chains/registry";

const ENV_NAME = "HEDERA_COUNCIL_WALLETS";
const chain = MARKET_CHAINS.chains.hedera;
const BLOCKCHAIN = circleBlockchain(chain.network);

async function main() {
  const wallets: CouncilWallets = {};
  try {
    Object.assign(wallets, JSON.parse(process.env[ENV_NAME] ?? "{}"));
  } catch {}
  const missing = activePersonas().map((p) => p.slug).filter((s) => !wallets[s]);
  if (missing.length) {
    console.log(`creating ${missing.length} wallets on ${BLOCKCHAIN}: ${missing.join(", ")}`);
    for (const w of await createWallets(missing, BLOCKCHAIN)) wallets[w.refId] = { id: w.id, address: w.address.toLowerCase() as `0x${string}` };
  }
  for (const [slug, w] of Object.entries(wallets)) {
    const [usdc, gas] = await Promise.all([usdcBalanceWei(chain, w.address).catch(() => 0n), gasBalanceWei(chain, w.address).catch(() => 0n)]);
    console.log(`${slug.padEnd(16)} ${w.address} ${indexToUsd(usdc).toFixed(2)} USDC ${formatEther(gas)} HBAR${gas === 0n ? "  <- needs HBAR for gas" : ""}`);
  }
  const line = `${ENV_NAME}=${JSON.stringify(wallets)}`;
  const envPath = ".env.local";
  const raw = readFileSync(envPath, "utf8");
  const re = new RegExp(`^${ENV_NAME}=.*$`, "m");
  writeFileSync(envPath, re.test(raw) ? raw.replace(re, line) : `${raw.trimEnd()}\n${line}\n`);
  console.log(`wrote ${ENV_NAME} (${Object.keys(wallets).length} personas) to ${envPath}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
