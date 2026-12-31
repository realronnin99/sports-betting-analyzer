import { consensus, gameMarket } from "./market";
import { americanToDecimal, removeVig } from "./odds";
import { mean } from "./stats";
import type { BookOdds, GameLines, PropMarket } from "./types";

/**
 * One book's prices at a line. Books often offer just one side of a line that
 * isn't their main one. For a spread, `over` is the home side and `under` the away side.
 */
export interface LinePrice {
  book: string;
  over: number | null;
  under: number | null;
}

export interface LineOption {
  line: number;
  prices: LinePrice[];
}

/** Two feeds can spell a book differently, such as "ESPN BET" and "ESPNBet". */
const sameBook = (x: string, y: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "") === y.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Every line any book offers for a prop, lowest first. */
export function lineOptions({ odds, alts = [] }: Pick<PropMarket, "odds" | "alts">): LineOption[] {
  const lines = new Map<number, LinePrice[]>();
  const add = (line: number, price: LinePrice) => {
    const listed = lines.get(line) ?? [];
    // Main prices are added first and win over a repeat of the same line.
    if (!listed.some((p) => sameBook(p.book, price.book))) lines.set(line, [...listed, price]);
  };
  for (const o of odds) add(o.line, { book: o.bookName, over: o.over, under: o.under });
  for (const { bookName, lines: more } of alts) for (const [line, over, under] of more) add(line, { book: bookName, over, under });
  return [...lines].map(([line, prices]) => ({ line, prices })).sort((x, y) => x.line - y.line);
}

/** The same for a game's spread or total, whose main lines may come from another feed. */
export const gameLineOptions = (odds: BookOdds[], key: "spread" | "total", more?: GameLines | null): LineOption[] =>
  lineOptions({ odds: gameMarket(odds, key).map((q) => ({ bookId: q.bookId, bookName: q.bookName, line: q.line!, over: q.a, under: q.b })), alts: more?.[key] });

/** The line most books call their main one. Each book in `more` lists its own main line first. */
export function usualLine(odds: BookOdds[], key: "spread" | "total", more?: GameLines | null): number | null {
  const main = consensus(gameMarket(odds, key))?.line;
  if (main !== undefined) return main;
  const firsts = (more?.[key] ?? []).flatMap((b) => b.lines.slice(0, 1).map(([line]) => line)).sort((x, y) => x - y);
  const votes = (line: number) => firsts.filter((l) => l === line).length;
  return firsts.length ? firsts.reduce((best, l) => (votes(l) > votes(best) ? l : best), firsts[Math.floor(firsts.length / 2)]) : null;
}

/** The best price on one side, or null when nobody offers it. */
export function bestPrice(prices: LinePrice[], side: "over" | "under"): { book: string; odds: number } | null {
  const offered = prices.flatMap((p) => { const odds = p[side]; return odds === null ? [] : [{ book: p.book, odds }]; });
  return offered.reduce<{ book: string; odds: number } | null>((best, p) => (!best || americanToDecimal(p.odds) > americanToDecimal(best.odds) ? p : best), null);
}

/** Chance of the over without the books' margin, or null when no book prices both sides. */
export function fairOver(prices: LinePrice[]): { over: number; margin: number; books: number } | null {
  const both = prices.flatMap((p) => (p.over !== null && p.under !== null ? [removeVig(p.over, p.under)] : []));
  return both.length ? { over: mean(both.map((f) => f.a)), margin: mean(both.map((f) => f.margin / (1 + f.margin))), books: both.length } : null;
}

const LINE = /\b(over|under)( +)(\d{1,3}(?:\.\d)?)(?![\d.+])/i;

/** Moves the number in "Over 6.5 rebounds" by one, or returns null when there isn't one to move. */
export function shiftLine(selection: string, by: 1 | -1): string | null {
  const found = LINE.exec(selection);
  const line = found ? Number(found[3]) + by : 0;
  return found && line > 0 && line < 1000 ? selection.replace(LINE, `$1$2${line}`) : null;
}
