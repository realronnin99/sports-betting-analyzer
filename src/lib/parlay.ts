import { trackHref, type BetDraft } from "./bet-link";
import { bookKey } from "./books";
import { americanToDecimal, decimalToAmerican, isValidAmerican } from "./odds";
import { question } from "./proven";
import type { PickPrice, Quote } from "./slip-check";
import { BET_MARKETS, LEAGUE_IDS } from "./types";

/** Prices picked for a parlay that hasn't been placed. `isOn` means a tapped price goes here and not to the bet form. */
export interface Parlay {
  isOn: boolean;
  picks: BetDraft[];
}

export const MAX_PARLAY = 12;
export const EMPTY: Parlay = { isOn: false, picks: [] };

const isText = (x: unknown): x is string => typeof x === "string" && x.length <= 120;

export function readParlay(x: unknown): Parlay {
  const p = x as Partial<Parlay> | null;
  if (typeof p !== "object" || p === null || !Array.isArray(p.picks)) return EMPTY;
  const picks = p.picks.filter((d: Partial<BetDraft> | null) => typeof d === "object" && d !== null && LEAGUE_IDS.some((l) => l === d.league) && BET_MARKETS.some((m) => m === d.market) &&
    [d.event, d.selection, d.book].every(isText) && typeof d.odds === "number" && isValidAmerican(d.odds) && (d.startsAt === undefined || isText(d.startsAt)));
  return { isOn: p.isOn === true, picks: picks.slice(0, MAX_PARLAY) };
}

export const samePrice = (x: BetDraft, y: BetDraft) => trackHref(x) === trackHref(y);

/** Adds a tapped price, or takes it out when it's already there. A parlay can't hold two answers to one question, so another side or line replaces the old one. */
export function togglePick(picks: BetDraft[], pick: BetDraft, now: number): { picks: BetDraft[]; did: "added" | "removed" | "swapped" | "full" } {
  if (picks.some((p) => samePrice(p, pick))) return { picks: picks.filter((p) => !samePrice(p, pick)), did: "removed" };
  const same = picks.findIndex((p) => question(p) === question(pick));
  if (same >= 0) return { picks: picks.map((p, i) => (i === same ? pick : p)), did: "swapped" };
  const upcoming = picks.filter((p) => !p.startsAt || Date.parse(p.startsAt) > now);
  return upcoming.length >= MAX_PARLAY ? { picks, did: "full" } : { picks: [...upcoming, pick], did: "added" };
}

/** Start times get corrected between price checks, so a small difference is still one game. Two games of a doubleheader are further apart. */
const SAME_START_MS = 2 * 3_600_000;
const isSameGame = (x: BetDraft, y: BetDraft) => x.league === y.league && x.event === y.event &&
  (!x.startsAt || !y.startsAt || Math.abs(Date.parse(x.startsAt) - Date.parse(y.startsAt)) < SAME_START_MS);

export const hasSameGame = (picks: BetDraft[]) => picks.some((x, i) => picks.slice(i + 1).some((y) => isSameGame(x, y)));

export interface ParlayBooks {
  /** What each book that lists every pick pays for all of them together, best first. */
  full: Quote[];
  /** The book that comes closest when none lists them all. */
  closest: { book: string; has: number } | null;
}

/** Multiplying prices is how books pay parlays across different games. It doesn't hold for picks from one game. */
export function parlayBooks(prices: PickPrice[]): ParlayBooks {
  const books = new Map<string, { book: string; decimal: number; has: number }>();
  for (const price of prices) {
    if (!price.found) continue;
    for (const { book, odds } of price.quotes) {
      const old = books.get(bookKey(book)) ?? { book, decimal: 1, has: 0 };
      books.set(bookKey(book), { ...old, decimal: old.decimal * americanToDecimal(odds), has: old.has + 1 });
    }
  }
  const all = [...books.values()].sort((x, y) => y.has - x.has || y.decimal - x.decimal || x.book.localeCompare(y.book));
  const full = all.filter((b) => b.has === prices.length).map((b) => ({ book: b.book, odds: decimalToAmerican(b.decimal) }));
  return { full, closest: full.length || !all.length ? null : { book: all[0].book, has: all[0].has } };
}
