import { americanToDecimal, removeVig } from "./odds";
import { mean } from "./stats";
import type { ProbabilityEstimate } from "./model/game";
import type { BookOdds, PropBookOdds } from "./types";

export type MarketKey = "moneyline" | "spread" | "total";
export const MARKET_KEYS: MarketKey[] = ["moneyline", "spread", "total"];

/** One book's two-way price. Side A = home / over, side B = away / under. */
export interface TwoWay {
  bookId: string;
  bookName: string;
  /** Line for side A (undefined for moneyline). */
  line?: number;
  a: number;
  b: number;
}

export function gameMarket(odds: BookOdds[], key: MarketKey): TwoWay[] {
  return odds.flatMap((o): TwoWay[] => {
    const book = { bookId: o.bookId, bookName: o.bookName };
    if (key === "moneyline") return o.moneyline ? [{ ...book, a: o.moneyline.home, b: o.moneyline.away }] : [];
    if (key === "spread") return o.spread ? [{ ...book, line: o.spread.homeLine, a: o.spread.home, b: o.spread.away }] : [];
    return o.total ? [{ ...book, line: o.total.line, a: o.total.over, b: o.total.under }] : [];
  });
}

export function propMarket(odds: PropBookOdds[]): TwoWay[] {
  return odds.map((o) => ({ bookId: o.bookId, bookName: o.bookName, line: o.line, a: o.over, b: o.under }));
}

export interface Consensus {
  /** The most commonly offered line, or the middle one when none is; prices at other lines aren't comparable. */
  line?: number;
  /** Average no-vig probability of side A at that line. */
  a: number;
  margin: number;
  books: number;
}

export function consensus(quotes: TwoWay[]): Consensus | null {
  if (!quotes.length) return null;
  const counts = new Map<number | undefined, number>();
  for (const q of quotes) counts.set(q.line, (counts.get(q.line) ?? 0) + 1);
  const sorted = quotes.map((q) => q.line ?? 0).sort((x, y) => x - y);
  const middle = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
  const off = (line?: number) => Math.abs((line ?? 0) - middle);
  // Ties must not depend on the order books are listed in.
  const line = [...counts].sort((x, y) => y[1] - x[1] || off(x[0]) - off(y[0]) || (x[0] ?? 0) - (y[0] ?? 0))[0][0];
  const fair = quotes.filter((q) => q.line === line).map((q) => removeVig(q.a, q.b));
  return { line, a: mean(fair.map((f) => f.a)), margin: mean(fair.map((f) => f.margin)), books: fair.length };
}

/**
 * Books offering the best number for a side: the most favorable line first,
 * then the best price at that line.
 */
export function bestBooks(quotes: TwoWay[], side: "a" | "b", key: MarketKey): Set<string> {
  if (!quotes.length) return new Set();
  // Bettors want: higher spread for home, lower total for overs; reversed for side B.
  const direction = (key === "total" ? -1 : 1) * (side === "a" ? 1 : -1);
  const score = (q: TwoWay) => (q.line ?? 0) * direction;
  const topLine = Math.max(...quotes.map(score));
  const atLine = quotes.filter((q) => score(q) === topLine);
  const topPrice = Math.max(...atLine.map((q) => americanToDecimal(q[side])));
  return new Set(atLine.filter((q) => americanToDecimal(q[side]) === topPrice).map((q) => q.bookId));
}

export interface Gap {
  model: ProbabilityEstimate;
  market: number;
  /** Model minus market, as a fraction. */
  diff: number;
  /** True when the market price sits inside the model's own 80% range. */
  withinUncertainty: boolean;
}

export function compare(model: ProbabilityEstimate, market: number): Gap {
  return {
    model,
    market,
    diff: model.p - market,
    withinUncertainty: market >= model.lo && market <= model.hi,
  };
}
