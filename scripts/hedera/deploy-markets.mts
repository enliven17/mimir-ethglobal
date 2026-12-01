/**
 * Deploy MimirFees and MimirPoolErc20 on Hedera (testnet by default), wired to Circle's USDC (an HTS token used through
 * its ERC-20 facade), and print the env lines for the app and the backend.
 *
 *   forge build
 *   HEDERA_DEPLOYER_KEY_FILE=~/.mimir-keys/hedera-testnet-deployer.key ORACLE_ADDRESS=0x… \
 *     node --import tsx scripts/hedera/deploy-markets.mts
 *
 * Env:
 *   HEDERA_DEPLOYER_KEY / HEDERA_DEPLOYER_KEY_FILE  ECDSA key (0x + 64 hex) of a Hedera account with HBAR for gas
 *   ORACLE_ADDRESS        the settlement key's address (never the owner, arbiter or fee recipient)
 *   HEDERA_NETWORK        testnet (default) | mainnet (also needs HEDERA_CONFIRM_MAINNET=1 and every role set)
 *   HEDERA_RPC            default Hashio
 *   HEDERA_OWNER / HEDERA_ARBITER / HEDERA_FEE_RECIPIENT / HEDERA_FEE_SIGNER   default the deployer on testnet
 *   HEDERA_DISPUTE_WINDOW seconds; default 3600 on testnet (the contracts refuse under a day off testnet)
 *   HEDERA_MIN_STAKE      USDC, default 0.1
 *   MIMIR_USDC_TOKEN_ID   stake token other than Circle's USDC, e.g. mUSD from scripts/hedera/create-musd.mts
 *   HEDERA_DEPLOY_VS=1    also deploy MimirV3Erc20 (VS duels); HEDERA_POOL_ADDRESS reuses a deployed pool, so a run
 *                         can add VS to an existing deployment
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, encodeDeployData, getAddress, isAddress, parseUnits, type Abi, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { viemChainOf, chainTransport } from "../../lib/chains/client";
import { hederaMarketChain } from "../../lib/chains/registry";

const e = process.env;
const root = fileURLToPath(new URL("../../", import.meta.url));
const chain = hederaMarketChain({ network: e.HEDERA_NETWORK, rpcUrl: e.HEDERA_RPC, usdcTokenId: e.MIMIR_USDC_TOKEN_ID });
const mainnet = chain.network === "mainnet";
if (mainnet && e.HEDERA_CONFIRM_MAINNET !== "1") throw new Error("mainnet deploy: set HEDERA_CONFIRM_MAINNET=1");

const keyFile = e.HEDERA_DEPLOYER_KEY_FILE?.trim().replace(/^~/, homedir());
const key = (keyFile ? readFileSync(keyFile, "utf8") : (e.HEDERA_DEPLOYER_KEY ?? "")).trim();
if (!/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error("HEDERA_DEPLOYER_KEY (or HEDERA_DEPLOYER_KEY_FILE) must be 0x + 64 hex (ECDSA)");
const account = privateKeyToAccount(key as Hex);

const role = (name: string, fallback: Address): Address => {
  const v = e[name]?.trim();
  if (v) {
    if (!isAddress(v, { strict: false })) throw new Error(`${name} is not an address`);
    return getAddress(v);
  }
  if (mainnet) throw new Error(`${name} is required on mainnet`);
  return fallback;
};
const oracleRaw = e.ORACLE_ADDRESS?.trim();
if (!oracleRaw || !isAddress(oracleRaw, { strict: false })) throw new Error("ORACLE_ADDRESS must be set");
const oracle = getAddress(oracleRaw);
const owner = role("HEDERA_OWNER", account.address);
const arbiter = role("HEDERA_ARBITER", owner);
const feeTo = role("HEDERA_FEE_RECIPIENT", account.address);
const feeSigner = role("HEDERA_FEE_SIGNER", account.address);
if ([owner, arbiter, feeTo].includes(oracle)) throw new Error("the oracle may not also be the owner, arbiter or fee recipient");

const window = BigInt(e.HEDERA_DISPUTE_WINDOW ?? (mainnet ? 86400 : 3600));
if (window < 0n || window > 7n * 86400n) throw new Error("HEDERA_DISPUTE_WINDOW must be 0..604800 seconds");
const minStakeText = (e.HEDERA_MIN_STAKE ?? "0.1").trim();
if (!/^\d+(\.\d{1,6})?$/.test(minStakeText)) throw new Error("HEDERA_MIN_STAKE must be USDC like 0.1");
const minStake = parseUnits(minStakeText, 6);

const viemChain = viemChainOf(chain);
const transport = chainTransport(chain);
const pub = createPublicClient({ chain: viemChain, transport });
const wallet = createWalletClient({ account, chain: viemChain, transport });
if ((await pub.getChainId()) !== chain.chainId) throw new Error(`RPC is not ${chain.name} (${chain.chainId})`);
const usdc = chain.usdc.address;
const decimals = await pub.readContract({
  address: usdc,
  abi: [{ type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] }],
  functionName: "decimals",
});
if (decimals !== 6) throw new Error(`USDC ${usdc} reports ${decimals} decimals; expected 6`);

const bal = await pub.getBalance({ address: account.address });
console.log(`${chain.name}: deployer ${account.address} (${Number(bal) / 1e18} HBAR), ${chain.usdc.symbol} ${chain.usdc.tokenId} (${usdc})
  owner ${owner}  arbiter ${arbiter}  oracle ${oracle}  fees to ${feeTo}  fee signer ${feeSigner}
  window ${window}s  min stake ${minStakeText} ${chain.usdc.symbol}`);

type Artifact = { abi: Abi; bytecode: { object: Hex } };
const art = (n: string): Artifact => JSON.parse(readFileSync(join(root, `forge-out/${n}.sol/${n}.json`), "utf8"));

/** Hedera enforces EIP-170: a runtime over 24,576 bytes would burn the deploy's gas and fail. */
const EIP170 = 24_576;

const deploy = async (name: string, args: unknown[]) => {
  const a = art(name);
  const runtime = (((a as { deployedBytecode?: { object: string } }).deployedBytecode?.object.length ?? 2) - 2) / 2;
  if (runtime > EIP170) throw new Error(`${name} runtime is ${runtime} bytes, over EIP-170 (${EIP170}); rebuild with \`forge build contracts/${name}.sol\``);
  const hash = await wallet.sendTransaction({ data: encodeDeployData({ abi: a.abi, bytecode: a.bytecode.object, args }) });
  const rc = await pub.waitForTransactionReceipt({ hash, timeout: 120_000 });
  if (rc.status !== "success" || !rc.contractAddress) throw new Error(`${name} deploy failed ${hash}`);
  console.log(`  ${name} ${rc.contractAddress} block ${rc.blockNumber}  ${chain.explorer}/transaction/${hash}`);
  return { address: getAddress(rc.contractAddress), block: rc.blockNumber, abi: a.abi };
};

const fees = e.HEDERA_FEES_ADDRESS?.trim()
  ? { address: getAddress(e.HEDERA_FEES_ADDRESS.trim()), block: 0n, abi: art("MimirFees").abi }
  : await deploy("MimirFees", [owner, feeSigner]);
const pool = e.HEDERA_POOL_ADDRESS?.trim()
  ? { address: getAddress(e.HEDERA_POOL_ADDRESS.trim()), block: 0n, abi: art("MimirPoolErc20").abi }
  : await deploy("MimirPoolErc20", [owner, arbiter, oracle, feeTo, fees.address, window, minStake, usdc]);
const v3 = e.HEDERA_DEPLOY_VS === "1" ? await deploy("MimirV3Erc20", [owner, arbiter, oracle, feeTo, fees.address, window, minStake, usdc]) : null;

const [u, f, m] = await Promise.all(
  (["usdc", "fees", "MIN_STAKE"] as const).map((fn) => pub.readContract({ address: pool.address, abi: pool.abi, functionName: fn })),
);
if (getAddress(u as string) !== usdc || getAddress(f as string) !== fees.address || m !== minStake) {
  throw new Error(`${pool.address} reads usdc ${u}, fees ${f}, min stake ${m}: not what was deployed`);
}
const fromBlock = fees.block || pool.block || v3?.block || 0n;
const vsLines = (prefix: string) => (v3 ? `\n${prefix}MIMIR_V3_ADDRESS=${v3.address}` : "");

console.log(`
# Site (.env.local / Vercel): lib/chains/registry.ts
NEXT_PUBLIC_HEDERA_NETWORK=${chain.network}
NEXT_PUBLIC_MIMIR_FEES_ADDRESS=${fees.address}
NEXT_PUBLIC_MIMIR_POOL_ADDRESS=${pool.address}${vsLines("NEXT_PUBLIC_")}
NEXT_PUBLIC_MIMIR_FROM_BLOCK=${fromBlock}
NEXT_PUBLIC_MIMIR_MIN_STAKE=${minStakeText}
NEXT_PUBLIC_MIMIR_USDC_TOKEN_ID=${chain.usdc.tokenId}
NEXT_PUBLIC_MIMIR_USDC_SYMBOL=${chain.usdc.symbol}

# Backend (npx convex env set …)
HEDERA_NETWORK=${chain.network}
MIMIR_FEES_ADDRESS=${fees.address}
MIMIR_POOL_ADDRESS=${pool.address}${vsLines("")}
MIMIR_FROM_BLOCK=${fromBlock}
MIMIR_MIN_STAKE=${minStakeText}
MIMIR_USDC_TOKEN_ID=${chain.usdc.tokenId}
MIMIR_USDC_SYMBOL=${chain.usdc.symbol}`);
