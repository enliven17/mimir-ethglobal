/**
 * Paying for an x402 resource from an agent's own Hedera account: the agent signs a USDC transfer to the seller, the
 * seller's facilitator co-signs as fee payer and submits it. A per-payment cap stops a seller from charging more than
 * the agent agreed to, and every purchase goes to the HCS ledger topic next to the agent's sales, so its costs are
 * auditable the same way as its revenue.
 *
 * Node only.
 */
import { createClientHederaSigner, PrivateKey } from "@x402/hedera";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import { decodePaymentResponseHeader, wrapFetchWithPaymentFromConfig } from "@x402/fetch";

import { submitHcs } from "../hedera/hcs";
import { serverMarketChains } from "../chains/registry";

// The server view (MIMIR_* env, falling back to NEXT_PUBLIC_*): the buyer runs in Convex, where only MIMIR_* is set.
const chain = serverMarketChains().chains.hedera;
const NETWORK = chain.network === "mainnet" ? "hedera:mainnet" : "hedera:testnet";

export interface PaidResult<T> {
  data: T;
  /** The settlement transaction, when the seller charged. */
  tx: string | null;
}

/**
 * A fetch that pays x402 prices in USDC from `accountId` (0.0.x) signed with its ECDSA key, up to `maxUsdc` per call.
 * `buyer` names the agent in the ledger.
 */
export function hederaPaidFetch(opts: { accountId: string; privateKey: string; maxUsdc: number; buyer: string }) {
  const signer = createClientHederaSigner(opts.accountId, PrivateKey.fromStringECDSA(opts.privateKey.replace(/^0x/, "")), { network: NETWORK });
  const paying = wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: NETWORK, client: new ExactHederaScheme(signer) }],
    spendControls: { maxAmountPerPayment: false, allowedAssets: [{ network: NETWORK, asset: chain.usdc.tokenId, maxAmountPerPayment: String(Math.round(opts.maxUsdc * 1e6)) }] },
  });
  return async function get<T>(url: string): Promise<PaidResult<T>> {
    const res = await paying(url, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`${url} → ${res.status}`);
    const header = res.headers.get("payment-response");
    const settled = header ? decodePaymentResponseHeader(header) : null;
    if (settled?.success) {
      await submitHcs("ledger", "x402-purchase", { buyer: opts.buyer, payer: opts.accountId, url, tx: settled.transaction, network: settled.network }).catch((err) =>
        console.warn(`[x402] HCS ledger: ${(err as Error).message}`),
      );
    }
    return { data: ((await res.json()) as { data: T }).data, tx: settled?.transaction ?? null };
  };
}
