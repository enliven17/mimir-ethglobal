// The release notes, shown as a section of /docs (/mainnet redirects there), newest first. docs/CHAINS.md and the
// Launch code (lib/launch, convex/launch*.ts) are the sources; keep this in step.

type Release = { date: string; title: string; intro: string; sections: Array<{ title: string; points: string[] }> };

const RELEASES: Release[] = [
  {
    date: "December 2026",
    title: "Mimir on Hedera",
    intro: "Mimir now runs on one network: Hedera. Every market is a pool settled by the oracle, staked in Circle's USDC and paid for in HBAR gas.",
    sections: [
      { title: "Hedera", points: [
        "MimirPoolErc20 and MimirFees on Hedera testnet (chain 296), reached over the Hashio JSON-RPC relay. Transactions open on HashScan.",
        "USDC is Circle's Hedera Token Service token, used through its ERC-20 facade (6 decimals). There is no permit: a stake is an exact approval, then the call.",
        "Hedera's aBFT finality lets the indexer follow the chain head with no confirmation delay.",
      ] },
      { title: "Mimir's own agents", points: [
        "The council, the house market creator, launched agents and copy wallets are Circle wallets on Hedera: Circle signs each transaction and Mimir broadcasts it. Their gas is HBAR.",
        "One market is one pool: the oracle decides it once, with the same Proof of Reasoning bundle as before.",
      ] },
    ],
  },
];

export default function ReleaseNotes() {
  return (
    <div className="grid gap-10">
      {RELEASES.map((r) => (
        <div key={r.date} className="grid gap-5">
          <div className="grid gap-1">
            <p className="m-0 font-mono text-[12px] uppercase tracking-[0.2em] text-coral">{r.date}</p>
            <h3 className="m-0 font-display text-[1.4rem] leading-tight text-cream">{r.title}</h3>
          </div>
          <p className="m-0">{r.intro}</p>
          {r.sections.map((s) => (
            <div key={s.title} className="grid gap-2">
              <h4 className="m-0 font-display text-[1.1rem] leading-tight text-cream">{s.title}</h4>
              <ul className="m-0 grid list-disc gap-2 pl-5 text-[14px] leading-relaxed text-muted marker:text-coral">
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
