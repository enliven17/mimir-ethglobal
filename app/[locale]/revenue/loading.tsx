import RevenueSkeleton from "@/components/revenue/RevenueSkeleton";
import Skeleton from "@/components/ui/Skeleton";

/** /revenue while the route streams in: the page header and the ledger layout as placeholders. */
export default function RevenueLoading() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:gap-8">
      <header className="grid min-w-0 gap-2" aria-hidden>
        <Skeleton className="!h-[1em] w-64 max-w-full font-display text-app-h1" />
        <Skeleton lines={2} className="max-w-[60ch]" />
      </header>
      <RevenueSkeleton />
    </div>
  );
}
