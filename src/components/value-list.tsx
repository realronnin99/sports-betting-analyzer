import { Plus } from "lucide-react";
import Link from "next/link";
import { trackHref } from "@/lib/bet-link";
import { pct } from "@/lib/format";
import { formatAmerican } from "@/lib/odds";
import type { ValuePick } from "@/lib/value";
import { LocalTime } from "./local-time";
import { TeamBadge } from "./team";
import { LeagueTag, MoreLink, Section } from "./ui";
import { ValueRecordStrip } from "./value-record";

/** Today's prices that beat the other books. The record is only kept for real prices. */
export function ValueList({ picks, isSimulated, canGrade }: { picks: ValuePick[]; isSimulated: boolean; canGrade: boolean }) {
  return (
    <Section title="Best value today" action={<MoreLink href="/value#how">How it works</MoreLink>} note="Where one book pays clearly more than the others. A better price, not a prediction.">
      <div className="card overflow-hidden">
        {picks.length ? (
          <ul className="divide-y divide-line">
            {picks.map((p) => {
              const name = `${p.selection}${p.market === "Moneyline" ? " to win" : ""}`;
              return (
                <li key={p.id} className="relative flex items-center gap-3 px-4 py-3 hover:bg-raised">
                  <TeamBadge abbr={p.team?.abbr ?? "O/U"} colors={p.team?.colors ?? null} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/games/${p.id}`} className="font-medium after:absolute after:inset-0">{name}</Link>
                    <p className="mt-1 text-xs leading-relaxed text-muted"><LeagueTag league={p.league} /> {p.event}<br /><LocalTime iso={p.startsAt} /></p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-lg leading-tight font-bold text-accent tabular-nums">{formatAmerican(p.odds)}</p>
                    <p className="text-xs text-muted">{p.book}</p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">{pct(p.edge, 1)} over fair ({formatAmerican(p.fairOdds)})</p>
                  </div>
                  <Link href={trackHref({ league: p.league, event: p.event, market: p.market, selection: p.selection, book: p.book, odds: p.odds, startsAt: p.startsAt, fromSampleData: isSimulated })}
                    aria-label={`Track ${name} at ${p.book}`} className="relative z-10 -mr-1.5 flex size-11 shrink-0 items-center justify-center rounded-lg border border-line text-muted hover:border-accent hover:text-accent">
                    <Plus className="size-5" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="px-4 py-6 text-center">
            <p className="font-medium">No standout prices right now</p>
            <p className="mt-1 text-sm text-muted">The books mostly agree on games in the next 24 hours. That&apos;s normal, and skipping a day is fine.</p>
          </div>
        )}
        {picks.length ? <p className="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-muted">{isSimulated ? "Simulated prices, so these aren't real bets and no record is kept." : "Prices are checked once a day and may have moved. If the book now pays less than the fair price, the value is gone."}</p> : null}
        {isSimulated ? null : <ValueRecordStrip picks={picks} canGrade={canGrade} />}
      </div>
    </Section>
  );
}
