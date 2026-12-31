import { removeVig } from "./odds";
import { mean } from "./stats";
import type { PropMarket } from "./types";

/** One book's prices at a line. Books often offer just one side of a line that isn't their main one. */
export interface LinePrice {
  book: string;
  over: number | null;
  under: number | null;
}

export interface LineOption {
  line: number;
  prices: LinePrice[];
}

/** Every line any book offers for a prop, lowest first. */
export function lineOptions({ odds, alts = [] }: Pick<PropMarket, "odds" | "alts">): LineOption[] {
  const lines = new Map<number, LinePrice[]>();
  const add = (line: number, price: LinePrice) => {
    const listed = lines.get(line) ?? [];
    // Main prices are added first and win over a repeat of the same line.
    if (!listed.some((p) => p.book === price.book)) lines.set(line, [...listed, price]);
  };
  for (const o of odds) add(o.line, { book: o.bookName, over: o.over, under: o.under });
  for (const { bookName, lines: more } of alts) for (const [line, over, under] of more) add(line, { book: bookName, over, under });
  return [...lines].map(([line, prices]) => ({ line, prices })).sort((x, y) => x.line - y.line);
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
