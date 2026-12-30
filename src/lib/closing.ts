import { closingPrice } from "./bets";
import { gameMarket } from "./market";
import { americanToDecimal, impliedProbability } from "./odds";
import { isPickedGame, parseGamePick } from "./results";
import type { Bet, GameDetail, LeagueId } from "./types";

const HOUR = 3_600_000;
/** Prices seen earlier than this before the start say little about the close. */
const MAX_HOURS_BEFORE = 12;
/** How long after the start a league's saved prices may still hold the game. */
export const HOURS_AFTER_START = 30;

const isMine = (bet: Bet) => !bet.fromSampleData && bet.market !== "Parlay";
const wantsClosing = (bet: Bet) => ["Moneyline", "Spread", "Total"].includes(bet.market) && (bet.closingOdds === undefined || bet.closingBy === "app");

/** Whether today's prices could add a start time or closing price to this bet. */
function needsPrices(bet: Bet, now: number): boolean {
  if (!isMine(bet)) return false;
  if (!bet.startsAt) return bet.result === "pending" && Date.parse(bet.placedAt) > now - 8 * 24 * HOUR;
  const start = Date.parse(bet.startsAt);
  return wantsClosing(bet) && start > now - HOURS_AFTER_START * HOUR && start < now + MAX_HOURS_BEFORE * HOUR;
}

export const leaguesNeeded = (bets: Bet[], now: number): LeagueId[] => [...new Set(bets.filter((b) => needsPrices(b, now)).map((b) => b.league))];

/** The current price of the same bet: at its own book when listed, else the middle of all books. */
export function currentPrice(bet: Bet, { game, odds }: GameDetail): number | null {
  const pick = parseGamePick(bet, { home: game.home.name, away: game.away.name });
  if (!pick) return null;
  const [side, line] = pick.key === "total" ? [pick.over ? "a" : "b", pick.line] as const
    : [pick.home ? "a" : "b", pick.key === "spread" ? (pick.home ? pick.line : -pick.line) : undefined] as const;
  // `|| 0` turns -0 into 0
  const same = gameMarket(odds, pick.key).filter((q) => (q.line ?? 0) === (line || 0));
  if (!same.length) return null;
  const own = bet.book.toLowerCase().replace(/[^a-z]/g, "");
  const listed = own && same.find((q) => own.includes(q.bookName.toLowerCase().replace(/[^a-z]/g, "")));
  const prices = same.map((q) => q[side]).sort((x, y) => americanToDecimal(x) - americanToDecimal(y));
  return listed ? listed[side] : prices[Math.floor((prices.length - 1) / 2)];
}

export type PricePatch = Pick<Bet, "startsAt" | "closingOdds" | "closingBy">;

/** What today's prices add to a bet, or null when nothing changes. */
export function priceUpdate(bet: Bet, games: GameDetail[], now: number): PricePatch | null {
  if (!needsPrices(bet, now)) return null;
  const found = games.filter((g) => g.game.league === bet.league && isPickedGame(bet, { startsAt: g.game.startsAt, home: g.game.home.name, away: g.game.away.name }));
  if (found.length !== 1) return null;
  const { game, pricesAt } = found[0];
  const start = Date.parse(game.startsAt);
  const patch: PricePatch = { startsAt: bet.startsAt ?? game.startsAt, closingOdds: bet.closingOdds, closingBy: bet.closingBy };
  if (wantsClosing(bet) && pricesAt && Date.parse(pricesAt) >= start - MAX_HOURS_BEFORE * HOUR) {
    const price = currentPrice(bet, found[0]);
    if (price !== null) Object.assign(patch, { closingOdds: price, closingBy: "app" });
    // The line has moved, so the price seen earlier is no longer the latest.
    else if (start > now) Object.assign(patch, { closingOdds: undefined, closingBy: undefined });
  }
  return patch.startsAt === bet.startsAt && patch.closingOdds === bet.closingOdds ? null : patch;
}

export interface ClosingSummary {
  bets: number;
  better: number;
  worse: number;
  /** Average advantage in break-even percentage points, as a fraction. */
  average: number;
}

/** Positive when the bet pays more than the closing price did. */
export function closingEdge(bet: Bet, now: number): number | null {
  const closing = closingPrice(bet, now);
  return closing === undefined ? null : impliedProbability(closing) - impliedProbability(bet.odds);
}

export function summarizeClosing(bets: Bet[], now: number): ClosingSummary | null {
  const edges = bets.map((b) => closingEdge(b, now)).filter((e) => e !== null);
  if (!edges.length) return null;
  return { bets: edges.length, better: edges.filter((e) => e > 0).length, worse: edges.filter((e) => e < 0).length, average: edges.reduce((a, b) => a + b, 0) / edges.length };
}
