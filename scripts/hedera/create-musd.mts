/**
 * Creates mUSD ("Mimir USD"), the stake token of Mimir's Hedera testnet markets: a Hedera Token Service token with 6
 * decimals like USDC, held by a treasury account that also holds the supply key, so the faucet and the agents can be
 * topped up by minting. Prints the env lines.
 *
 *   HEDERA_TREASURY_ID=0.0.x HEDERA_TREASURY_KEY_FILE=~/.mimir-keys/hedera-testnet-deployer.key \
 *     node --import tsx scripts/hedera/create-musd.mts [initial supply in mUSD, default 1000000]
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { AccountId, Client, PrivateKey, TokenCreateTransaction, TokenSupplyType, TokenType } from "@hiero-ledger/sdk";

import { tokenAddress } from "../../lib/chains/registry";
import { backdatedTxId } from "../../lib/hedera/hcs";

const e = process.env;
const id = e.HEDERA_TREASURY_ID?.trim();
const keyFile = e.HEDERA_TREASURY_KEY_FILE?.trim().replace(/^~/, homedir());
const key = (keyFile ? readFileSync(keyFile, "utf8") : (e.HEDERA_TREASURY_KEY ?? "")).trim().replace(/^0x/, "");
if (!id || !/^[0-9a-fA-F]{64}$/.test(key)) throw new Error("set HEDERA_TREASURY_ID and HEDERA_TREASURY_KEY(_FILE) (ECDSA hex)");
if (e.HEDERA_NETWORK === "mainnet") throw new Error("mUSD is a testnet token: on mainnet the markets use Circle's USDC");
const supply = BigInt(process.argv[2] ?? "1000000");

const treasuryKey = PrivateKey.fromStringECDSA(key);
const treasury = AccountId.fromString(id);
const client = Client.forTestnet().setOperator(treasury, treasuryKey);

const tx = await new TokenCreateTransaction()
  .setTransactionId(backdatedTxId(treasury))
  .setTokenName("Mimir USD")
  .setTokenSymbol("mUSD")
  .setTokenMemo("Mimir Markets test stablecoin on Hedera testnet: stakes, agent payments and x402")
  .setDecimals(6)
  .setInitialSupply(supply * 1_000_000n)
  .setTokenType(TokenType.FungibleCommon)
  .setSupplyType(TokenSupplyType.Infinite)
  .setTreasuryAccountId(treasury)
  .setSupplyKey(treasuryKey.publicKey)
  .setAdminKey(treasuryKey.publicKey)
  .freezeWith(client)
  .execute(client);
const tokenId = (await tx.getReceipt(client)).tokenId!;
const address = tokenAddress(tokenId.toString());
console.log(`mUSD ${tokenId}  ${address}  https://hashscan.io/testnet/token/${tokenId}
  ${supply} mUSD minted to the treasury ${id}

# Site and backend: lib/chains/registry.ts
NEXT_PUBLIC_MIMIR_USDC_TOKEN_ID=${tokenId}
NEXT_PUBLIC_MIMIR_USDC_SYMBOL=mUSD
MIMIR_USDC_TOKEN_ID=${tokenId}
MIMIR_USDC_SYMBOL=mUSD`);
client.close();
