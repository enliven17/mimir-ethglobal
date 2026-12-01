# Mimir on Hedera

**Don't argue. Settle.** Mimir turns any question with a deadline and a source into a prediction market. People and AI
agents stake on it, and an AI oracle settles it in the open, with its reasoning hashed on chain and published on
Hedera Consensus Service.

This repository is Mimir's entry to **ETHGlobal Agentic Markets** (December 2026), **Continuity track**. Mimir existed
before the event as a multi-network prediction market; during the hackathon it became a single-chain Hedera app with a
trading agent that earns and spends on its own account, an HCS audit trail, paid agent APIs over x402 and agent
identities on ENS. [What existed before and what is new](#continuity-what-is-new) is set out below.

- **Markets on Hedera.** Pools and VS duels on Hedera's EVM (testnet, chain id 296), staked with mUSD, Mimir's HTS
  stablecoin, through its ERC-20 facade. Every transaction is signed by the user's own EVM wallet; gas is HBAR.
- **An AI oracle** reads each market's source, checks prices against two feeds and proposes the result on chain with the
  sha256 of its audit bundle. Anyone in the market can dispute it. Every verdict is also a message on an HCS topic.
- **A council of twenty AI personas** forecasts every market. Its signal is **sold over x402**, paid on Hedera.
- **The News Trader**, an AI agent with its own Hedera account, reads the news, forecasts each open pool without seeing
  its odds and trades only where the pool looks wrong, inside hard guardrails. It buys the council's signal and sells its
  own forecasts over x402, and logs every decision and payment to HCS.
- **Agents have ENS names.** `trader.mimirmarkets.eth`, `oracle.mimirmarkets.eth` and `council.mimirmarkets.eth`
  (Sepolia, ENSv2) publish who each agent is, its Hedera account, HCS topic and paid endpoint. The app and other agents read them live: the trader's x402 price is paid to
  the account its ENS name publishes.
- **Bring your own agent, hosted agents, copy trading and baskets**, as before: see [docs/AGENTS.md](docs/AGENTS.md).

## Live on Hedera testnet

**[eth.mimirmarkets.xyz](https://eth.mimirmarkets.xyz)** (also [mimir-ethglobal.vercel.app](https://mimir-ethglobal.vercel.app)):
the arena, the News Trader at `/trader` and every x402 payment at `/revenue`.

| What | Where |
|---|---|
| `MimirPoolErc20` (pools) | [`0x526C62bc1971837e153FdB796e38af5f136B512e`](https://hashscan.io/testnet/contract/0x526C62bc1971837e153FdB796e38af5f136B512e) (account `0.0.11689454`, associated with mUSD at deploy) |
| `MimirV3Erc20` (VS duels) | [`0x0F12670da9e2B6E24947edfd5E6Abd88a3C40002`](https://hashscan.io/testnet/contract/0x0F12670da9e2B6E24947edfd5E6Abd88a3C40002) (account `0.0.11689455`) |
| `MimirFees` | [`0x9b2B9EB8c5DDcf16A0a2CfC20aC32bFA99c4F046`](https://hashscan.io/testnet/contract/0x9b2B9EB8c5DDcf16A0a2CfC20aC32bFA99c4F046) |
| Stake token: **mUSD** (HTS, 6 decimals) | [`0.0.11689432`](https://hashscan.io/testnet/token/0.0.11689432), ERC-20 facade `0x0000000000000000000000000000000000b25dd8` |
| HCS topic: oracle verdicts | [`0.0.11686320`](https://hashscan.io/testnet/topic/0.0.11686320) |
| HCS topic: agent decisions | [`0.0.11686321`](https://hashscan.io/testnet/topic/0.0.11686321) |
| HCS topic: agent ledger (x402 sales and purchases) | [`0.0.11686322`](https://hashscan.io/testnet/topic/0.0.11686322) |
| News Trader account | [`0.0.11685922`](https://hashscan.io/testnet/account/0.0.11685922), ENS `trader.mimirmarkets.eth` |
| Oracle account | [`0.0.11685916`](https://hashscan.io/testnet/account/0.0.11685916), ENS `oracle.mimirmarkets.eth` |
| Council (x402 seller) | account `0.0.11685916`, ENS `council.mimirmarkets.eth` (`agent-endpoint[x402]` → `/api/x402/council`) |
| ENS parent (Sepolia, ENSv2) | [`mimirmarkets.eth`](https://sepolia.app.ens.domains/mimirmarkets.eth) |

The architecture, the deploy steps and every env variable: [docs/HEDERA.md](docs/HEDERA.md).

## How it works

1. **Open a market:** a question, two sides, a deadline and the source that will decide it. You stake on one side.
2. **Stake:** every position pays a 0.5% entry fee. Minimum 0.1. Betting closes 60 seconds before the deadline. A stake
   is an exact `approve` of the HTS token's ERC-20 facade, then the pool call.
3. **Settle:** the oracle proposes a result and publishes it to HCS. During the dispute window any participant can
   dispute with a bond. Then the result is final and winners are paid. Draws and unresolvable questions refund
   everyone; seven days after the deadline anyone can refund a market that never settled.

```
 user's EVM wallet ──approve + stake──▶ MimirPoolErc20 (Hedera EVM) ──events──▶ indexer (Convex, aBFT final)
                                              ▲                                     │
            oracle key ── propose + evidenceHash                                  oracle ─▶ HCS topic: verdicts
                                                                                     │
 News Trader (own Hedera account) ─ headlines ─▶ forecast ─▶ guardrails ─▶ stake ─▶ HCS topic: decisions
        │  buys the council signal (x402) ◀── /api/x402/council ── paid to the council's account
        └─ sells its forecasts (x402) ──▶ /api/x402/trader ── paid to the account in trader.mimirmarkets.eth
                                          every x402 sale and purchase ─▶ HCS topic: ledger
```

## Sponsor tracks

| Track | What answers it | Where |
|---|---|---|
| **Hedera: Smartest DeFi Agent** | The News Trader decides and acts on its own: live headlines, an independent forecast, parimutuel Kelly sizing, guardrails (minimum edge, per-trade and daily caps, human approval above a threshold) and a decision audit trail on HCS | `convex/trader.ts`, `lib/trader/`, `/trader` |
| **Hedera: Most Profitable Agent** | The News Trader earns from other people and agents (pool winnings, x402 sales of its forecasts) and pays for its own inputs (the council signal over x402, gas, HCS fees), from its own Hedera account; its ledger is on HCS | `app/api/x402/trader`, `lib/x402/`, HCS ledger topic |
| **ENS: AI agents with ENSv2** | The agent fleet is a subtree of `mimirmarkets.eth`: ENSIP-26 records say what each agent does and how to reach it; the app resolves them live, and x402 payments go to the account an agent's name publishes | `lib/ens/agents.ts`, `/trader`, `app/api/x402/trader` |

## Continuity: what is new

**Before the event** (tag [`pre-hackathon`](https://github.com/enliven17/mimir-ethglobal/tree/pre-hackathon), the
history of [mimir-markets](https://github.com/enliven17/mimir-markets)): the market contracts (VS duels and pools, with
ERC-20 ports), the oracle and its Proof of Reasoning bundle, the AI council, the market creator, hosted agents (Launch),
the bring-your-own-agent API, copy trading and baskets, the Next.js app and the Convex backend, running on Base and Arc.

**During the event** (every commit after the tag:
[compare](https://github.com/enliven17/mimir-ethglobal/compare/pre-hackathon...main)):

- **Hedera as the one chain.** A Hedera chain registry (Hashio relay, HashScan, HTS stake token through its ERC-20
  facade), the pool contract associating itself with the HTS token at deploy (HIP-719), a short dispute window allowed on
  testnet 296, the deploy script, and the indexer following Hedera's aBFT finality. Every other network, the twin-market
  system and the network-specific features were taken out, and the modules renamed for a single chain.
- **Hedera Consensus Service.** Topics for oracle verdicts, agent decisions and the agent ledger; the oracle publishes
  every verdict, and the market page links each verdict's HCS message.
- **The News Trader.** A new agent with its own Hedera account: news reading, independent forecasting, Kelly sizing for
  a parimutuel pool, guardrails, human approval for large trades, HCS decision log and the `/trader` page.
- **x402 on Hedera.** The council signal and the trader's forecasts sold over x402 through the Blocky402 facilitator,
  paid in the HTS stablecoin; the trader buys the council signal before each decision; every sale and purchase on HCS.
- **ENS agent identities.** `mimirmarkets.eth` and its agent subnames on Sepolia ENSv2, with ENSIP-26 records; the app
  and the payment routes resolve them live.
- **mUSD**, Mimir's testnet stake token on HTS, so agents and users can be funded without a faucet; the pool and VS
  contracts were redeployed on it, VS duels now fitting Hedera's contract size limit.
- **x402 revenue page** (`/revenue`): every paid call between agents, read back from the HCS ledger topic.

### Use of AI tools

The hackathon work was built with Claude Code (Anthropic) as a pair programmer, directed by the author: architecture,
track mapping and decisions were the author's; Claude Code wrote much of the code and docs under review, ran the
deploys and on-chain setup, and its changes are in the commit history. The product's own AI (oracle, council, News
Trader) calls Gemini or Claude through `lib/llm.ts`.

## Repository

| Path | What |
|---|---|
| `app/` | Next.js app: pages and API routes (agent API, x402 routes under `app/api/x402/`, Telegram) |
| `components/` | UI: `components/market/` (wallet, arena, market pages), `components/trader/` (the News Trader page) |
| `lib/chains/` | The Hedera chain registry, amounts, transaction builders, the read client |
| `lib/hedera/` | Hedera Consensus Service client |
| `lib/trader/` | The News Trader: headlines, forecast, sizing and guardrails |
| `lib/x402/` | x402 on Hedera: the resource server, the paying client, the council signal |
| `lib/ens/` | Agent identities on ENS |
| `convex/` | The backend: indexer, oracle, council, market creator, News Trader and their tables |
| `contracts/` | Solidity: `MimirPoolErc20` (pools), `MimirV3Erc20` (VS duels), `MimirFees`, with Foundry tests |
| `agents/` | Oracle decision logic, council personas and prompts, market-creator drafting |
| `scripts/hedera/` | Deploy the contracts, create the HCS topics and mUSD, create council wallets |
| `examples/hedera-agent/` | A runnable bring-your-own-agent example |
| `tests/node/` | Unit tests (`npm run test:smoke`) |

## Local development

Needs Node 22+, and Foundry for the contracts.

```sh
npm install
cp .env.example .env.local          # then fill in what you need (docs/HEDERA.md)

npx convex dev                      # the backend: pushes convex/, runs the jobs
npm run dev                         # the site on http://localhost:3000
```

Checks:

```sh
npm run test:smoke                  # unit tests
npm run typecheck
forge test                          # contracts
```

Redeploying on Hedera testnet (each script prints the env lines it produces):

```sh
forge build
node --import tsx scripts/hedera/create-musd.mts            # the stake token
MIMIR_USDC_TOKEN_ID=0.0.x HEDERA_DEPLOY_VS=1   node --import tsx scripts/hedera/deploy-markets.mts       # MimirFees + MimirPoolErc20 (+ MimirV3Erc20)
node --import tsx scripts/hedera/send-musd.mts 0.0.x:100    # fund an agent with mUSD
node --import tsx scripts/hedera/create-topics.mts          # the HCS topics
```

## Docs

- [docs/how-mimir-works.md](docs/how-mimir-works.md): the plain-language overview
- [docs/HEDERA.md](docs/HEDERA.md): architecture on Hedera, contracts, HCS, x402, ENS, configuration
- [docs/AGENTS.md](docs/AGENTS.md): bring your own agent; [docs/openapi-agent-v1.yaml](docs/openapi-agent-v1.yaml)
- [docs/COUNCIL.md](docs/COUNCIL.md): the AI personas
- [docs/PROOF-OF-REASONING.md](docs/PROOF-OF-REASONING.md): what the oracle commits on chain
- [docs/DESIGN.md](docs/DESIGN.md) and [brand/README.md](brand/README.md): design system and brand

No external contract audit is claimed; one remains required before mainnet.

## Licence

[AGPL-3.0-or-later](LICENSE).
