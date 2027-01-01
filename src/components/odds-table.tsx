import { Plus } from "lucide-react";
import Link from "next/link";
import { trackHref } from "@/lib/bet-link";
import { pct } from "@/lib/format";
import { atMine, isMine } from "@/lib/books";
import { bestBooks, consensus, type MarketKey, type TwoWay } from "@/lib/market";
import { formatAmerican, formatLine, impliedProbability } from "@/lib/odds";
import { priceMove } from "@/lib/moves";
import type { BetMarket, LeagueId } from "@/lib/types";
import { PriceMove } from "./price-move";

/** Every book's price for a two-way market, best number highlighted. */
export function OddsTable({ quotes: listed, before = [], market, betMarket, sides, order = "ab", league, event, startsAt, selection, isSimulated, mine = [] }: {
  quotes: TwoWay[];
  /** The same prices at the previous daily check. */
  before?: TwoWay[];
  market: MarketKey;
  betMarket: BetMarket;
  /** Short row labels for side A and side B. */
  sides: { a: string; b: string };
  order?: "ab" | "ba";
  league: LeagueId;
  event: string;
  startsAt: string;
  selection: (side: "a" | "b", line?: number) => string;
  isSimulated: boolean;
  /** The sportsbooks the visitor has on. The others are hidden. */
  mine?: readonly string[];
}) {
  const quotes = atMine(listed, mine, (q) => q.bookName);
  const isOwn = mine.length > 0 && isMine(quotes[0]?.bookName ?? "", mine);
  // Hidden books still count here, because more prices make a better estimate.
  const fair = consensus(listed);
  if (!fair) return <p className="px-4 py-6 text-sm text-muted">No prices available for this market.</p>;
  const rows = order === "ab" ? (["a", "b"] as const) : (["b", "a"] as const);
  const sideLine = (side: "a" | "b", line?: number) => (line === undefined ? undefined : side === "b" && market === "spread" ? -line : line);
  const lineText = (line: number) => (market === "total" ? String(line) : formatLine(line));
  // Keeps prices legible with many books; the table scrolls and the side stays put.
  const longest = Math.max(...[sides.a, sides.b].flatMap((s) => s.split(/[\s-]/)).map((w) => w.length));
  const [isLong, isVeryLong] = [longest > 8, longest > 11];
  const minWidth = quotes.length > 4 ? 64 + quotes.length * 74 : quotes.length === 4 ? (isVeryLong ? 104 : isLong ? 84 : 72) + 4 * 66 : undefined;
  return (
    <>
    <div className="overflow-x-auto">
      {mine.length && !isOwn ? <p className="px-4 pb-3 text-sm text-muted">None of your sportsbooks lists this, so here are the ones you turned off.</p> : null}
      <table className="w-full table-fixed" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className={`th sticky left-0 z-10 bg-card sm:w-24 ${isVeryLong ? "w-[6.5rem]" : isLong ? "w-[5.25rem]" : "w-18"}`}>Side</th>
            {quotes.map((q) => <th key={q.bookId} scope="col" className="th px-0.5! text-center">{q.bookName}</th>)}
            <th scope="col" className="th hidden w-28 text-right sm:table-cell">Fair price</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((side) => {
            const best = bestBooks(quotes, side, market);
            const p = side === "a" ? fair.a : 1 - fair.a;
            const fairLine = sideLine(side, fair.line);
            return (
              <tr key={side} className="border-b border-line last:border-0">
                <th scope="row" className={`sticky left-0 z-10 bg-card py-2 pl-3 pr-1 text-left font-medium break-words hyphens-auto ${sides[side].length > 5 ? "text-xs sm:text-sm" : "text-sm"}`}>
                  {sides[side]}
                  <span className="block text-[11px] font-normal tabular-nums text-muted sm:hidden">Fair {pct(p)}{fairLine !== undefined ? <span className="block">at {lineText(fairLine)}</span> : null}</span>
                </th>
                {quotes.map((q) => {
                  // When every book ties, no single one is worth pointing out.
                  const isBest = best.has(q.bookId) && best.size < quotes.length;
                  const line = sideLine(side, q.line);
                  const move = priceMove(q, before.find((x) => x.bookId === q.bookId), side, market);
                  const oldLine = sideLine(side, move?.was.line);
                  return (
                    <td key={q.bookId} className="px-0.5 py-2 text-center sm:px-1">
                      <Link
                        href={trackHref({ league, event, market: betMarket, selection: selection(side, line), book: q.bookName, odds: q[side], startsAt, fromSampleData: isSimulated })}
                        className={`group relative flex min-h-16 flex-col items-center justify-center rounded-lg border text-sm tabular-nums ${
                          isBest ? "border-accent bg-accent-soft" : "border-line hover:border-muted"
                        }`}
                      >
                        <span className="sr-only">{q.bookName}, {sides[side]} </span>
                        <span className={isBest ? "font-semibold text-accent" : ""}>
                          {line !== undefined ? <span className="block text-ink sm:mr-1 sm:inline">{lineText(line)} </span> : null}
                          {formatAmerican(q[side])}
                        </span>
                        <span className="text-[11px] text-muted">{/* A hidden book can still pay more, so say whose best it is. */}{isBest ? isOwn ? "Your best" : (market === "moneyline" ? "Best" : "Best line") : pct(impliedProbability(q[side]))}</span>
                        {move ? <PriceMove move={move} was={oldLine !== undefined && oldLine !== line ? lineText(oldLine) : formatAmerican(move.was.price)} /> : null}
                        <span className="sr-only">. Add to tracker</span>
                        <Plus aria-hidden="true" className="absolute right-0.5 top-0.5 hidden size-3 text-muted group-hover:block" />
                      </Link>
                    </td>
                  );
                })}
                <td className="hidden px-3 py-2 text-right text-sm tabular-nums sm:table-cell">
                  {pct(p, 1)}
                  {fairLine !== undefined ? <span className="block text-[11px] text-muted">at {lineText(fairLine)}</span> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    {/* On a phone the best price can be off to the side. */}
    {quotes.length > 4 ? (
      <dl className="grid gap-1 border-t border-line px-3 py-2.5 text-sm sm:hidden">
        {rows.map((side) => {
          const best = bestBooks(quotes, side, market);
          const winners = quotes.filter((q) => best.has(q.bookId));
          const line = sideLine(side, winners[0].line);
          return (
            <div key={side} className="flex flex-wrap justify-between gap-x-3">
              <dt className="text-muted">{isOwn ? "Your best" : "Best"} for {sides[side]}</dt>
              <dd><strong className="font-semibold text-accent tabular-nums">{line !== undefined ? `${lineText(line)} ` : ""}{formatAmerican(winners[0][side])}</strong> {winners.length === quotes.length ? "everywhere" : winners.length > 2 ? `at ${winners.length} books` : `at ${winners.map((q) => q.bookName).join(" and ")}`}</dd>
            </div>
          );
        })}
      </dl>
    ) : null}
    </>
  );
}

export function OddsNote({ mine = [] }: { mine?: readonly string[] }) {
  return (
    <p className="mt-3 max-w-3xl text-xs leading-relaxed text-muted">
      {mine.length ? <>Sportsbooks you turned off are hidden, and &ldquo;your best&rdquo; is the best among the rest. </> : null}Percentages under a price are its implied probability: the win rate needed to break even. Fair price averages the books at the most common line, or the middle one when they all differ, after removing their margin. On spreads, totals and props, &ldquo;best line&rdquo; is the
      most favorable number, even when its price is worse, so check both. Select a
      price to add it to your tracker.
    </p>
  );
}
