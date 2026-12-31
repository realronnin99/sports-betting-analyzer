import { impliedProbability, isValidAmerican, profitOnWin } from "./odds";
import { mean, wilson } from "./stats";
import { BET_MARKETS, LEAGUE_IDS, type Bet, type BetLeg, type BetResult } from "./types";

const cents = (x: number) => Math.round(x * 100) / 100;

/** The person's own money on a bet. */
export const ownStake = (bet: Bet): number => (bet.isBonus ? 0 : bet.stake);

export function betProfit(bet: Bet): number {
  if (bet.result === "won") return cents(profitOnWin(bet.odds, bet.stake));
  return bet.result === "lost" ? 0 - ownStake(bet) : 0;
}

/** The final price before the game, once there is one. Until the start, a price found by the app is only the latest. */
export const closingPrice = (bet: Bet, now: number): number | undefined =>
  bet.closingBy === "app" && bet.result === "pending" && !(bet.startsAt && Date.parse(bet.startsAt) <= now) ? undefined : bet.closingOdds;

const DAY = 86_400_000;
/** Still open well after its game should have ended, as when a game is postponed. Without a start time, allow a week for it. */
export const isOverdue = (bet: Bet, now: number): boolean =>
  bet.result === "pending" && now - Date.parse(bet.startsAt ?? bet.placedAt) > (bet.startsAt ? 2 : 9) * DAY;

/** The same bet entered twice, as when a slip is scanned again. Settled ones count for two weeks, since a game that's over is easy to scan again. */
export const isRepeat = (a: Bet, b: Bet): boolean =>
  (b.result === "pending" || Math.abs(Date.parse(a.placedAt) - Date.parse(b.placedAt)) < 14 * DAY) && a.id !== b.id && a.league === b.league && a.market === b.market && a.odds === b.odds && a.stake === b.stake && Boolean(a.isBonus) === Boolean(b.isBonus) && a.book === b.book &&
  a.event === b.event && a.selection === b.selection && (a.legs ?? []).map((l) => l.selection).join("|") === (b.legs ?? []).map((l) => l.selection).join("|");

export interface BetSummary {
  won: number;
  lost: number;
  push: number;
  pending: number;
  openStake: number;
  /** Own money on settled bets, pushes included. */
  staked: number;
  profit: number;
  /** Per dollar of their own money. Bonus bets don't count, since winning one takes none. */
  roi: number | null;
  /** Settled bonus bets. */
  bonus: number;
  winRate: number | null;
  winRateRange: { lo: number; hi: number };
  /** Average win rate needed to break even at the prices taken. */
  breakEven: number | null;
}

export function summarize(bets: Bet[]): BetSummary {
  const by = (r: BetResult) => bets.filter((b) => b.result === r);
  const [won, lost, push, pending] = [by("won"), by("lost"), by("push"), by("pending")];
  const decided = [...won, ...lost];
  const settled = [...decided, ...push];
  const staked = cents(settled.reduce((a, b) => a + ownStake(b), 0));
  const profit = cents(settled.reduce((a, b) => a + betProfit(b), 0));
  return {
    won: won.length,
    lost: lost.length,
    push: push.length,
    pending: pending.length,
    openStake: cents(pending.reduce((a, b) => a + ownStake(b), 0)),
    staked,
    profit,
    roi: staked ? settled.reduce((a, b) => a + (b.isBonus ? 0 : betProfit(b)), 0) / staked : null,
    bonus: settled.filter((b) => b.isBonus).length,
    winRate: decided.length ? won.length / decided.length : null,
    winRateRange: wilson(won.length, decided.length),
    breakEven: decided.length ? mean(decided.map((b) => impliedProbability(b.odds))) : null,
  };
}

export interface ProfitPoint {
  date: string;
  profit: number;
  total: number;
  label: string;
}

export function profitHistory(bets: Bet[]): ProfitPoint[] {
  let total = 0;
  return bets
    .filter((b) => b.result !== "pending")
    .map((b) => ({ b, at: b.settledAt ?? b.placedAt }))
    .sort((x, y) => x.at.localeCompare(y.at))
    .map(({ b, at }) => {
      const profit = betProfit(b);
      total = cents(total + profit);
      return { date: at, profit, total, label: b.selection };
    });
}

export function groupSummaries<K extends string>(bets: Bet[], key: (b: Bet) => K) {
  const groups = new Map<K, Bet[]>();
  for (const b of bets) groups.set(key(b), [...(groups.get(key(b)) ?? []), b]);
  return [...groups].map(([k, list]) => ({ key: k, ...summarize(list) })).filter((g) => g.won + g.lost + g.push > 0);
}

export function isLeg(x: unknown): x is BetLeg {
  if (typeof x !== "object" || x === null) return false;
  const l = x as Record<string, unknown>;
  return (
    typeof l.selection === "string" && l.selection.length > 0 && typeof l.event === "string" &&
    LEAGUE_IDS.some((id) => id === l.league) && BET_MARKETS.some((m) => m === l.market) &&
    ["pending", "won", "lost", "push"].includes(l.result as string)
  );
}

/** Validates untrusted JSON (browser storage or a restored backup). */
export function isBet(x: unknown): x is Bet {
  if (typeof x !== "object" || x === null) return false;
  const b = x as Record<string, unknown>;
  const text = (v: unknown) => typeof v === "string" && v.length > 0;
  const date = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v));
  return (
    text(b.id) && text(b.event) && text(b.selection) && typeof b.book === "string" &&
    LEAGUE_IDS.some((l) => l === b.league) &&
    BET_MARKETS.some((m) => m === b.market) &&
    ["pending", "won", "lost", "push"].includes(b.result as string) &&
    typeof b.odds === "number" && isValidAmerican(b.odds) &&
    typeof b.stake === "number" && b.stake > 0 && Number.isFinite(b.stake) &&
    date(b.placedAt) &&
    (b.settledAt === undefined || date(b.settledAt)) &&
    (b.updatedAt === undefined || date(b.updatedAt)) &&
    (b.legs === undefined || (Array.isArray(b.legs) && b.legs.length <= 30 && b.legs.every(isLeg))) &&
    (b.startsAt === undefined || date(b.startsAt)) &&
    (b.isBonus === undefined || typeof b.isBonus === "boolean") &&
    (b.closingBy === undefined || b.closingBy === "app") &&
    (b.closingOdds === undefined || (typeof b.closingOdds === "number" && isValidAmerican(b.closingOdds)))
  );
}

/** Quotes a CSV cell and defuses spreadsheet formulas in typed text. */
function csvCell(v: string | number | undefined): string {
  if (v === undefined) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function betsToCsv(bets: Bet[], now = Date.now()): string {
  const header = "placed,league,event,market,selection,book,odds,stake,result,profit,closing_odds,from_sample_data,picks,bonus_bet";
  const rows = bets.map((b) =>
    [b.placedAt, b.league, b.event, b.market, b.selection, b.book, b.odds, b.stake, b.result, betProfit(b), closingPrice(b, now), b.fromSampleData ? "yes" : "no", b.legs?.map((l) => l.selection).join("; "), b.isBonus ? "yes" : "no"]
      .map(csvCell).join(","),
  );
  return [header, ...rows].join("\n");
}
