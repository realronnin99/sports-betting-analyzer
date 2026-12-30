import type { BookOdds, GameDetail, LeagueId } from "../../types";
import { isValidAmerican } from "../../odds";
import { command, hasStorage } from "../redis";
import { BOOK_NAMES } from "./odds-api";
import { restAfterFailure } from "./rest";

/**
 * Keeps a small copy of each day's prices for a few days, so today's can show
 * which way they moved. Uses prices that were already paid for.
 */
const KEEP_SECONDS = 3 * 86_400;
const key = (league: LeagueId, day: string) => `prices:v1:${league}:${day}`;
const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

type Row = [string, ...(number | null)[]];
type Prices = Map<string, BookOdds[]>;

export function pack(games: GameDetail[]): string {
  return JSON.stringify(Object.fromEntries(games.map((g) => [g.game.id, g.odds.map(({ bookId, moneyline: m, spread: s, total: t }): Row => [
    bookId, m?.home ?? null, m?.away ?? null, s?.homeLine ?? null, s?.home ?? null, s?.away ?? null, t?.line ?? null, t?.over ?? null, t?.under ?? null,
  ])])));
}

export function unpack(text: string): Prices {
  const saved: unknown = JSON.parse(text);
  const prices: Prices = new Map();
  if (typeof saved !== "object" || saved === null) return prices;
  for (const [id, rows] of Object.entries(saved)) {
    if (!Array.isArray(rows)) continue;
    prices.set(id, rows.flatMap((row: unknown): BookOdds[] => {
      if (!Array.isArray(row) || !Object.hasOwn(BOOK_NAMES, String(row[0]))) return [];
      const [bookId, mh, ma, line, sh, sa, total, over, under] = row;
      const priced = (...x: unknown[]) => x.every((v) => typeof v === "number" && isValidAmerican(v));
      return [{
        bookId, bookName: BOOK_NAMES[bookId],
        ...(priced(mh, ma) ? { moneyline: { home: mh, away: ma } } : {}),
        ...(typeof line === "number" && priced(sh, sa) ? { spread: { homeLine: line, home: sh, away: sa } } : {}),
        ...(typeof total === "number" && priced(over, under) ? { total: { line: total, over, under } } : {}),
      }];
    }));
  }
  return prices;
}

/** Storage is asked once per league and day on each server, and never holds a page up for long. */
const loaded = new Map<string, Prices>();
const quick = (...args: (string | number)[]) =>
  Promise.race([command(...args), new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Storage is slow")), 1_500))]);

/** Saves the day's prices and adds the previous day's to each game. Without them, games come back unchanged. */
export async function withYesterday(league: LeagueId, day: string, games: GameDetail[]): Promise<GameDetail[]> {
  if (!hasStorage() || !games.length) return games;
  const name = key(league, day);
  try {
    const before = loaded.get(name) ?? await restAfterFailure(name, async () => {
      const [text] = await Promise.all([
        quick("GET", key(league, dayBefore(day))),
        // The first copy of the day stays, since later ones are missing games that have started.
        quick("SET", name, pack(games), "NX", "EX", KEEP_SECONDS),
      ]);
      const prices: Prices = typeof text === "string" ? unpack(text) : new Map();
      if (loaded.size > 50) loaded.clear();
      loaded.set(name, prices);
      return prices;
    });
    return games.map((g) => {
      const previous = before.get(g.game.id);
      return previous?.length ? { ...g, previous } : g;
    });
  } catch {
    // Arrows are a bonus; prices still show without them.
    return games;
  }
}

/** For tests. */
export const forgetYesterday = () => loaded.clear();
