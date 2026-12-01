/**
 * Mimir's paid agent APIs over x402, settled on Hedera. A caller gets a 402 with the price (USDC, the HTS token), signs
 * a Hedera transfer, and retries; the facilitator (Blocky402 by default) verifies it, co-signs as fee payer and submits
 * it, and only then does the route run. Every settled sale is also written to the HCS ledger topic, so an agent's
 * revenue can be audited from a mirror node.
 *
 *   X402_FACILITATOR_URL   default Blocky402's hosted facilitator for the network
 *
 * Server only.
 */
import { HTTPFacilitatorClient, x402ResourceServer, type RouteConfig } from "@x402/core/server";
import { ExactHederaScheme } from "@x402/hedera/exact/server";

import { submitHcs } from "../hedera/hcs";
import { serverMarketChains } from "../chains/registry";

const chain = serverMarketChains().chains.hedera;
export const X402_NETWORK = chain.network === "mainnet" ? "hedera:mainnet" : "hedera:testnet";
const FACILITATOR = process.env.X402_FACILITATOR_URL?.trim() || (chain.network === "mainnet" ? "https://api.blocky402.com" : "https://api.testnet.blocky402.com");

let server: x402ResourceServer | null = null;

/** One resource server per process; settled sales land on the HCS ledger topic (best effort). */
export function x402Server(): x402ResourceServer {
  if (server) return server;
  server = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR })).register(X402_NETWORK, new ExactHederaScheme());
  server.onAfterSettle(async ({ requirements, result }) => {
    if (!result.success) return;
    await submitHcs("ledger", "x402-sale", {
      resource: (requirements.extra as Record<string, unknown> | undefined)?.resource ?? null,
      payTo: requirements.payTo,
      payer: result.payer ?? null,
      amount: requirements.amount,
      asset: requirements.asset,
      tx: result.transaction,
      network: result.network,
    }).catch((err) => console.warn(`[x402] HCS ledger: ${(err as Error).message}`));
  });
  return server;
}

/** A Hedera account id (0.0.x), or null. */
export const hederaAccountId = (v: string | null | undefined) => (v && /^\d+\.\d+\.\d+$/.test(v.trim()) ? v.trim() : null);

/** A route paid in USDC on Hedera: `usdc` is a decimal amount ("0.01"), paid to `payTo` (a Hedera account id, or a resolver of one). */
export function usdcRoute(payTo: string | (() => Promise<string>), usdc: string, description: string, resource: string): RouteConfig {
  const [whole, frac = ""] = usdc.split(".");
  const amount = (BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, "0").slice(0, 6))).toString();
  return {
    accepts: { scheme: "exact", network: X402_NETWORK, payTo, price: { amount, asset: chain.usdc.tokenId, extra: { resource } }, maxTimeoutSeconds: 120 },
    description,
    mimeType: "application/json",
    serviceName: "Mimir Markets",
  };
}
