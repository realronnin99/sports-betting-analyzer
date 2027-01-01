import { bookKey } from "./books";
import { isFight } from "./matchup";
import type { BookOdds, GameDetail, GameLines, LineAlts } from "./types";

/** A book's main line comes first in its list. One that prices only a single side isn't a full offer. */
function mainLine({ bookName, lines }: LineAlts) {
  const [first] = lines;
  return first && first[1] !== null && first[2] !== null ? { bookName, line: first[0], a: first[1], b: first[2] } : null;
}

/** The second feed's prices, one entry per book. */
function secondFeed(lines: GameLines): BookOdds[] {
  const books = new Map<string, BookOdds>();
  const add = (bookName: string, odds: Partial<BookOdds>) => {
    const key = bookKey(bookName);
    books.set(key, { ...(books.get(key) ?? { bookId: key, bookName }), ...odds });
  };
  for (const { bookName, a, b } of lines.win ?? []) add(bookName, { moneyline: { home: a, away: b } });
  for (const alts of lines.spread) { const m = mainLine(alts); if (m) add(m.bookName, { spread: { homeLine: m.line, home: m.a, away: m.b } }); }
  for (const alts of lines.total) { const m = mainLine(alts); if (m) add(m.bookName, { total: { line: m.line, over: m.a, under: m.b } }); }
  return [...books.values()];
}

/**
 * Adds the sportsbooks, and the bets, that only the second feed prices. The main
 * feed's own prices are never replaced, so changes since its last check still hold.
 */
export function withMoreBooks(detail: GameDetail, lines: GameLines | null | undefined): GameDetail {
  if (!lines || isFight(detail.game)) return detail;
  const filled: string[] = [];
  const left = new Map(secondFeed(lines).map((o) => [bookKey(o.bookName), o]));
  const own = detail.odds.map((o): BookOdds => {
    const extra = left.get(bookKey(o.bookName));
    left.delete(bookKey(o.bookName));
    if (!extra || !((extra.moneyline && !o.moneyline) || (extra.spread && !o.spread) || (extra.total && !o.total))) return o;
    filled.push(o.bookName);
    return { ...o, moneyline: o.moneyline ?? extra.moneyline, spread: o.spread ?? extra.spread, total: o.total ?? extra.total };
  });
  const added = [...left.values()];
  if (!added.length && !filled.length) return detail;
  // In alphabetical order like the main feed, so each book stays in about the same place.
  const odds = [...own, ...added].sort((x, y) => x.bookName.localeCompare(y.bookName));
  // With nothing from the main feed, these are simply the game's prices.
  if (!detail.odds.length) return { ...detail, odds, pricesAt: lines.at };
  return { ...detail, odds, ...(lines.at ? { more: { books: [...filled, ...added.map((o) => o.bookName)], at: lines.at } } : {}) };
}
