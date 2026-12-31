import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { trackHref } from "@/lib/bet-link";
import { pct } from "@/lib/format";
import { LEAGUES } from "@/lib/leagues";
import { formatAmerican } from "@/lib/odds";
import type { LeagueId } from "@/lib/types";
import type { ValueScan } from "@/lib/value";
import { LocalTime } from "./local-time";
import { TeamBadge } from "./team";
import { LeagueTag, MoreLink, Section } from "./ui";
import { ValueRecordStrip } from "./value-record";

const count = (n: number) => `${n} ${n === 1 ? "game" : "games"}`;

/** Says why the list is empty, instead of always claiming the books agree. */
function emptyReason({ checked, thin, waiting }: ValueScan): { title: string; text: string } {
  if (!checked && waiting.length) return { title: "Waiting for fresh prices", text: "Prices are checked a few hours before games, when more books have posted. Older ones can't be trusted." };
  if (!checked) return { title: "No games in the next 24 hours", text: "This covers the NFL, NBA, MLB and NHL." };
  if (thin === checked) return { title: "Not enough prices to compare", text: `Too few books have posted the same bets for ${checked === 1 ? "the one game" : `the ${count(checked)}`} coming up.` };
  return {
    title: "No standout prices right now",
    text: `Checked ${count(checked)}. ${thin ? `${thin} didn't have enough books to compare, and on the rest the books mostly agree.` : "The books mostly agree."} Skipping a day is fine.`,
  };
}

type Checks = { league: LeagueId; at?: string }[];

const NextChecks = ({ checks }: { checks: Checks }) => (
  <ul aria-label="Next price checks" className="mt-2 grid gap-1 text-xs text-muted">
    {checks.map(({ league, at }) => <li key={league}>{LEAGUES[league].label}: {at ? <>new prices from <LocalTime iso={at} /></> : "new prices later today"}</li>)}
  </ul>
);
const Record = ({ mine }: { mine: number }) => <><Suspense fallback={<div className="min-h-14 border-t border-line bg-raised/40" />}><ValueRecordStrip /></Suspense>{mine ? <p className="bg-raised/40 px-4 pb-2.5 text-xs text-muted">The record covers every sportsbook, not just yours.</p> : null}</>;

/** Today's prices that beat the other books. The record is only kept for real prices. */
export function ValueList({ scan, nextChecks, isSimulated, mine, elsewhere }: {
  scan: ValueScan;
  nextChecks: Checks;
  isSimulated: boolean;
  /** How many of the visitor's sportsbooks this covers, or 0 for every one. */
  mine: number;
  /** Good prices at sportsbooks they don't use, when theirs have none. */
  elsewhere: number;
}) {
  const { picks } = scan;
  const empty = elsewhere ? { title: "Nothing stands out at your sportsbooks", text: `${elsewhere} better-than-usual ${elsewhere === 1 ? "price is" : "prices are"} at others.` } : emptyReason(scan);
  if (!picks.length) {
    return (
      <Section title="Best value today" action={<MoreLink href="/value#how">How it works</MoreLink>}>
        <div className="card overflow-hidden">
          <div className="px-4 py-3">
            <p className="text-sm font-medium">{empty.title}</p>
            <p className="mt-0.5 text-sm text-muted">{empty.text}</p>
            {nextChecks.length ? <NextChecks checks={nextChecks} /> : null}
          </div>
          {isSimulated ? null : <Record mine={mine} />}
        </div>
      </Section>
    );
  }
  return (
    <Section title="Best value today" action={<MoreLink href="/value#how">How it works</MoreLink>} note={mine ? "Where one of your sportsbooks pays clearly more than the others. A better price, not a prediction." : "Where one book pays clearly more than the others. A better price, not a prediction."}>
      <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {picks.map((p) => {
              const name = `${p.selection}${p.market === "Moneyline" ? " to win" : ""}`;
              return (
                <li key={p.id} className="relative flex items-center gap-3 px-4 py-3 hover:bg-raised">
                  <TeamBadge abbr={p.team?.abbr ?? "O/U"} colors={p.team?.colors ?? null} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/games/${p.id}`} className="font-medium after:absolute after:inset-0">{name}</Link>
                    <p className="mt-1 text-xs leading-relaxed text-muted"><LeagueTag league={p.league} /> {p.event}<br /><LocalTime iso={p.startsAt} /></p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums"><span className="font-medium text-accent">{pct(p.edge, 1)} over</span> fair ({formatAmerican(p.fairOdds)})</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xl leading-tight font-bold text-accent tabular-nums">{formatAmerican(p.odds)}</p>
                    <p className="text-xs text-muted">{p.book}</p>
                  </div>
                  <Link href={trackHref({ league: p.league, event: p.event, market: p.market, selection: p.selection, book: p.book, odds: p.odds, startsAt: p.startsAt, fromSampleData: isSimulated })}
                    aria-label={`Track ${name} at ${p.book}`} className="relative z-10 -mr-1.5 flex size-11 shrink-0 items-center justify-center rounded-xl border border-line text-muted hover:border-accent hover:text-accent">
                    <Plus className="size-5" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        <p className="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-muted">{isSimulated ? "Simulated prices, so these aren't real bets and no record is kept." : "Prices are checked once a day, a few hours before games, and may have moved. If the book now pays less than the fair price, the value is gone."}</p>
        {nextChecks.length ? <div className="border-t border-line px-4 pb-2.5"><NextChecks checks={nextChecks} /></div> : null}
        {isSimulated ? null : <Record mine={mine} />}
      </div>
    </Section>
  );
}
