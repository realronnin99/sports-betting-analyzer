import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, PageHeader } from "@/components/ui";
import { ValueHistory } from "@/components/value-record";
import { pct } from "@/lib/format";
import { MAX_EDGE, MAX_PICKS, MAX_PRICE_AGE_HOURS, MIN_EDGE, MIN_OTHER_BOOKS } from "@/lib/value";

export const metadata: Metadata = { title: "Best value record" };

export default function ValuePage() {
  return (
    <>
      <PageHeader title="Best value record">Every pick the app has made, including the losers. Everyone sees the same record. Nobody placed these bets; the dollar amounts are for scorekeeping.</PageHeader>
      <Suspense fallback={<Loading />}><ValueHistory /></Suspense>
      <section id="how" className="mt-8 max-w-2xl scroll-mt-20">
        <h2 className="mb-2 text-lg font-semibold">How picks are made</h2>
        <div className="grid gap-3 text-sm leading-relaxed text-muted">
          <p>For each NFL, NBA, MLB and NHL game in the next 24 hours, the app takes the best price and compares it with the average of at least {MIN_OTHER_BOOKS} other books at the same line, after removing their margins. That average is the &ldquo;fair&rdquo; price.</p>
          <p>A price makes the list when it beats fair by {pct(MIN_EDGE)} to {pct(MAX_EDGE)}. Bigger gaps are left out because they&apos;re usually mistakes or out of date. So are big favorites and long shots, where the average is less reliable. The list shows up to {MAX_PICKS} picks, one per game.</p>
          <p>Each league&apos;s prices are checked once a day, about four hours before most of its games. Prices more than {MAX_PRICE_AGE_HOURS} hours old are never used.</p>
          <p>Beating fair by 3% means an average gain of $3 for every $100 bet, but only if the other books have the chances right. They&apos;re often close and sometimes wrong. Even good prices lose often, and long losing runs are normal.</p>
        </div>
        <h2 className="mt-8 mb-2 text-lg font-semibold">How the record is kept</h2>
        <div className="grid gap-3 text-sm leading-relaxed text-muted">
          <p>The app looks for picks several times a day, whether or not anyone is using it, and saves each one with its price the first time it appears. It&apos;s never removed or swapped for a better one. Final scores grade it the next day.</p>
          <p>Shortly before a pick&apos;s game, the app checks prices once more and compares the pick with the other books&apos; average. If the line has moved, it only notes whether it moved in the pick&apos;s favor. Some picks miss this check, because it&apos;s skipped when the month&apos;s data allowance is running low.</p>
          <p>Postponed games, and any not graded within about nine days, stay marked &ldquo;Not graded&rdquo; and count in neither column.</p>
        </div>
      </section>
    </>
  );
}
