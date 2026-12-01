import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

// MIMIR_BACKEND_OFF=1 in a deployment's env turns every job below into a no-op (the old testnet backend).
// Node actions (oracle, council, watchdog, creator) are what the Convex compute quota pays for: keep them sparse.
// Free-plan friendly intervals (~75% fewer calls & Node-action compute).
// User actions still trigger instant indexing via markets:poke.
const crons = cronJobs();
crons.interval("discovery cleanup", { hours: 6 }, internal.discovery.sweep, {});
// The Hedera indexer every 60s (~43k calls/mo).
crons.interval("hedera indexer", { seconds: 60 }, internal.indexer.sync, { chain: "hedera" });
// Settles, finalizes, refunds and pays on Hedera (convex/oracle.ts).
crons.interval("oracle", { minutes: 5 }, internal.oracle.tick, {});
// The council: forecast takes on open markets (convex/council.ts).
crons.interval("council", { minutes: 30 }, internal.council.tick, {});
// The News Trader: reads headlines and trades open pools from its own Hedera account (convex/trader.ts).
crons.interval("news trader", { minutes: 20 }, internal.trader.tick, {});
// The house market creator: drafts and opens pools every 2 hours (convex/creator.ts).
crons.interval("market creator", { hours: 2 }, internal.creator.tick, {});
// The app store's housekeeping (convex/appStore.ts).
crons.interval("app store sweep", { minutes: 30 }, internal.appStore.sweep, {});
// The watchdog: admin alerts (convex/watch.ts).
crons.interval("watchdog", { minutes: 30 }, internal.watch.tick, {});
// Mimir Launch agents: no-op until LAUNCH_AGENTS=1.
crons.interval("launch agents", { minutes: 30 }, internal.launchTick.tick, {});
crons.interval("launch agent markets", { hours: 2 }, internal.launchMarketsDb.createAll, {});
export default crons;
