import { SURFACE } from "@/components/arena/surface";
import Skeleton from "@/components/ui/Skeleton";
import { Strip, StripCell } from "@/components/ui/Strip";

// Inline-block inside a sized text line, so each placeholder row is as tall as the real one.
const bar = (w: string) => <Skeleton className={`!h-[1em] ${w} inline-block align-middle`} />;
const VALUE = <Skeleton className="!h-[1em] w-20 max-w-full" />;

function CardSkeleton({ title }: { title: string }) {
  return (
    <section className={`${SURFACE} p-4`}>
      <h2 className="m-0 mb-2 text-[14px] text-cream">{title}</h2>
      <ul className="m-0 grid list-none p-0" aria-hidden>
        {[0, 1].map((i) => (
          <li key={i} className="flex justify-between gap-3 border-b border-line py-2 text-[13px] last:border-0">
            {bar("w-32")}
            {bar("w-28")}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** /revenue before the ledger answers: the KPI strip, both breakdown cards and four payment rows, at their real sizes. */
export default function RevenueSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true">
      <p className="sr-only">
        Reading the ledger…
      </p>
      <Strip label="x402 totals">
        {["Paid calls sold", "Earned", "Paying agents", "Paid calls bought", "Spent"].map((l) => (
          <StripCell key={l} label={l} value={VALUE} />
        ))}
      </Strip>
      <div className="grid gap-4 sm:grid-cols-2">
        <CardSkeleton title="By endpoint" />
        <CardSkeleton title="By seller account" />
      </div>
      <section className={`${SURFACE} p-4`}>
        <h2 className="m-0 mb-1 text-[14px] text-cream">Recent payments</h2>
        <ol className="m-0 grid list-none p-0" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 border-b border-line py-2.5 text-[13px] last:border-0">
              <span>{bar("w-44 max-w-full")}</span>
              <span className="text-right">{bar("w-20")}</span>
              <span className="text-[12px]">{bar("w-60 max-w-full")}</span>
              <span className="text-right text-[12px]">{bar("w-32")}</span>
            </li>
          ))}
        </ol>
        <p className="m-0 mt-3 text-[12px]" aria-hidden>
          {bar("w-72 max-w-full")}
        </p>
      </section>
    </div>
  );
}
