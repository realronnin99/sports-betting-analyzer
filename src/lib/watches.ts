import { isMine } from "./books";
import { americanToDecimal, isValidAmerican } from "./odds";
import type { PickPrice, Quote } from "./slip-check";
import { BET_MARKETS, LEAGUE_IDS, type Bet } from "./types";

/** A bet someone wants to hear about once it pays `target` or better. */
export type Watch = Pick<Bet, "id" | "league" | "event" | "market" | "selection"> & { startsAt: string; target: number };

/** The same limit as one price lookup, so a whole list can be checked at once. */
export const MAX_WATCHES = 20;
/** A postponed game can move a little, but a price for the teams' next meeting is a different bet. */
const SAME_GAME_MS = 36 * 3_600_000;

const isText = (x: unknown, max = 120): x is string => typeof x === "string" && x.length > 0 && x.length <= max;

/** Copies only the known fields, so nothing else reaches the server. */
export function readWatch(x: unknown): Watch | null {
  const w = (typeof x === "object" && x !== null ? x : {}) as Partial<Record<keyof Watch, unknown>>;
  const [league, market] = [LEAGUE_IDS.find((l) => l === w.league), BET_MARKETS.find((m) => m === w.market)];
  if (!league || !market || market === "Parlay" || market === "Other" || !isText(w.id, 64) || !isText(w.event) || !isText(w.selection)) return null;
  if (!isText(w.startsAt, 40) || Number.isNaN(Date.parse(w.startsAt)) || typeof w.target !== "number" || !isValidAmerican(w.target)) return null;
  return { id: w.id, league, market, event: w.event, selection: w.selection, startsAt: w.startsAt, target: w.target };
}

export const isUpcoming = (w: Watch, now: number) => Date.parse(w.startsAt) > now;

/** Adds one, replacing an older one on the same bet and dropping games that have started. Null when the list is full. */
export function addTo(list: Watch[], watch: Watch, now: number): Watch[] | null {
  const rest = list.filter((w) => isUpcoming(w, now) && !(w.league === watch.league && w.event === watch.event && w.market === watch.market && w.selection === watch.selection));
  return rest.length < MAX_WATCHES ? [watch, ...rest] : null;
}

/** The best price at the sportsbooks someone uses, or null. Unlike elsewhere, others never stand in: an alert should be one they can act on. */
export function bestFor(watch: Watch, price: PickPrice | undefined, books: readonly string[]): Quote | null {
  if (!price?.found || Math.abs(Date.parse(price.startsAt) - Date.parse(watch.startsAt)) > SAME_GAME_MS) return null;
  return price.quotes.find((q) => isMine(q.book, books)) ?? null;
}

export const pays = (odds: number, target: number) => americanToDecimal(odds) >= americanToDecimal(target) - 1e-9;

/** American odds skip from -100 to +100, so count from there to move them evenly. */
const toScale = (odds: number) => (odds > 0 ? odds - 100 : odds + 100);
const fromScale = (x: number) => (x >= 0 ? 100 + x : x - 100);

/** Three better prices to choose from, further apart for long odds. */
export function targetsFor(odds: number): number[] {
  const x = toScale(odds);
  const step = Math.max(5, Math.round(Math.abs(x) * 0.01) * 5);
  const start = Math.floor(x / 5) * 5;
  return [1, 2, 4].map((n) => fromScale(start + n * step));
}
