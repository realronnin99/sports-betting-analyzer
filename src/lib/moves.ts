import { bestBooks, consensus, gameMarket, type MarketKey, type TwoWay } from "./market";
import { americanToDecimal } from "./odds";
import type { BookOdds } from "./types";

/** How one book's offer changed for one side since the previous daily check. */
export interface Move {
  /** "up" is better for the bettor than before, "down" is worse. "mixed" traded a better line for a worse price, or the reverse. */
  direction: "up" | "down" | "mixed";
  was: { line?: number; price: number };
}

export function priceMove(now: TwoWay, before: TwoWay | undefined, side: "a" | "b", key: MarketKey): Move | null {
  if (!before) return null;
  // Same preference as `bestBooks`: more points for the side, a lower total for overs.
  const better = (key === "total" ? -1 : 1) * (side === "a" ? 1 : -1);
  const line = Math.sign(((now.line ?? 0) - (before.line ?? 0)) * better);
  const price = Math.sign(americanToDecimal(now[side]) - americanToDecimal(before[side]));
  if (!line && !price) return null;
  return { direction: line * price < 0 ? "mixed" : line + price > 0 ? "up" : "down", was: { line: before.line, price: before[side] } };
}

/** Whether the best price to win on a side pays more or less than the best one did. */
export function bestPriceMove(quotes: TwoWay[], before: TwoWay[], side: "a" | "b"): Move | null {
  const top = (list: TwoWay[]) => list.find((q) => bestBooks(list, side, "moneyline").has(q.bookId));
  const now = top(quotes);
  return now ? priceMove(now, top(before), side, "moneyline") : null;
}

/** The home team's market win chance then and now, judged only by books listed both times. Null when it moved less than a point. */
export function chanceMove(odds: BookOdds[], before: BookOdds[] | undefined): { was: number; now: number } | null {
  const then = gameMarket(before ?? [], "moneyline");
  const today = gameMarket(odds, "moneyline");
  const now = consensus(today.filter((q) => then.some((t) => t.bookId === q.bookId)));
  const was = consensus(then.filter((q) => today.some((t) => t.bookId === q.bookId)));
  return now && was && Math.abs(now.a - was.a) >= 0.01 ? { was: was.a, now: now.a } : null;
}
