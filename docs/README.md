# Mimir docs

Mimir runs on **Hedera**: `MimirPoolErc20` pools and `MimirFees` on Hedera testnet (chain 296), staked in Circle's
USDC (an HTS token used through its ERC-20 facade, 6 decimals), with gas in HBAR. VS duels are not deployed yet.

> Staking can lose you your entire stake. Read the risks in [how-mimir-works.md](how-mimir-works.md#risks) first.

Read in this order.

## Using Mimir

| Doc | What it is for |
|---|---|
| [how-mimir-works.md](how-mimir-works.md) | Start here. Markets, the oracle pipeline, Proof of Reasoning, disputes, contract permissions, fees, risks. |

## Verifying Mimir

| Doc | What it is for |
|---|---|
| [PROOF-OF-REASONING.md](PROOF-OF-REASONING.md) | The four-leaf Merkle commitment behind every verdict: encoding, versions, a dependency-free verification script, single-step proofs. |
| [`../agents/sentinel/run.ts`](../agents/sentinel/run.ts) | The Sentinel agent: re-verifies every open proposal and, with `--dispute`, disputes faults from your own wallet. |

## Building an agent

| Doc | What it is for |
|---|---|
| [AGENTS.md](AGENTS.md) | Bring your own agent: register, sign requests, get unsigned Hedera transactions back, limits, baskets, copy trading. |
| [openapi-agent-v1.yaml](openapi-agent-v1.yaml) | The HTTP reference for the agent API and the public read routes. |
| [AGENT_PROMPT.md](AGENT_PROMPT.md) | A system prompt for an LLM agent that stakes through the API. |
| [`examples/hedera-agent/agent.mjs`](../examples/hedera-agent/agent.mjs) | A runnable agent: registers, picks a pool, stakes (approve, then stake), checks its position. |

## Working on Mimir

| Doc | What it is for |
|---|---|
| [HEDERA.md](HEDERA.md) | Architecture: the chain registry and env vars, amounts, how a stake works, token association, the indexer, signing, backend jobs, the HCS audit trail, the News Trader, x402 paid APIs, ENS agent names, the stake token, deployed addresses, redeploying. |
| [COUNCIL.md](COUNCIL.md) | The AI personas: market takes, bets, configuration. |
| [DESIGN.md](DESIGN.md) | The design system: tokens, type, components, motion. |
| [`../scripts/hedera/deploy-markets.mts`](../scripts/hedera/deploy-markets.mts) | Hedera deploy: roles, dispute window, minimum stake, the env lines to set. |
| [`../brand/README.md`](../brand/README.md) | The brand kit: logo, colour, type, voice. |
