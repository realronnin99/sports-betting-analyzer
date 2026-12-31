import { betProfit, groupSummaries, ownStake, summarize, type BetSummary } from "./bets";
import { summarizeClosing, type ClosingSummary } from "./closing";
import { periodStart } from "./limits";
import type { Bet } from "./types";

/** The day a bet belongs to. Results the app fills in arrive the next morning, so the game's own day comes first. */
const betDay = (b: Bet) => new Date(b.startsAt ?? (b.settledBy === "app" ? b.placedAt : b.settledAt) ?? b.placedAt);

const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
/** The Monday this many weeks away, in the person's own time zone. */
export const shiftWeek = (monday: Date, weeks: number) => addDays(monday, weeks * 7);

const pad = (n: number) => String(n).padStart(2, "0");
export const weekParam = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Reads a week from a link, or null when it isn't a day in this week or an earlier one. */
export function parseWeek(text: string | null, now: Date): Date | null {
  const m = /^(20\d{2})-(\d{2})-(\d{2})$/.exec(text ?? "");
  if (!m) return null;
  const monday = periodStart("week", new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return monday <= now ? monday : null;
}

export function weekLabel(monday: Date): string {
  const end = addDays(monday, 6);
  const text = (d: Date, year: boolean) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) });
  return `${text(monday, monday.getFullYear() !== end.getFullYear())} – ${text(end, true)}`;
}

export interface Recap {
  settled: Bet[];
  summary: BetSummary;
  /** Monday to Sunday. */
  days: { date: Date; profit: number; bets: number }[];
  bestBet: Bet | null;
  worstBet: Bet | null;
  markets: ReturnType<typeof groupSummaries>;
  closing: ClosingSummary | null;
  /** Bets placed this week, whatever happened to them. */
  placed: { bets: number; stake: number };
}

const cents = (x: number) => Math.round(x * 100) / 100;

/** One week of the person's own bets. Bets on simulated prices never count. */
export function weekRecap(bets: Bet[], monday: Date, now: number): Recap {
  const end = shiftWeek(monday, 1);
  const isIn = (d: Date) => d >= monday && d < end;
  const real = bets.filter((b) => !b.fromSampleData);
  const settled = real.filter((b) => b.result !== "pending" && isIn(betDay(b)));
  const placed = real.filter((b) => isIn(new Date(b.placedAt)));
  const byProfit = settled.filter((b) => betProfit(b) !== 0).sort((x, y) => betProfit(y) - betProfit(x));
  const [first, last] = [byProfit[0], byProfit.at(-1)];
  return {
    settled, summary: summarize(settled),
    days: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      const mine = settled.filter((b) => betDay(b).toDateString() === date.toDateString());
      return { date, bets: mine.length, profit: cents(mine.reduce((a, b) => a + betProfit(b), 0)) };
    }),
    bestBet: first && betProfit(first) > 0 ? first : null,
    worstBet: last && betProfit(last) < 0 ? last : null,
    markets: groupSummaries(settled, (b) => b.market).sort((x, y) => y.profit - x.profit),
    closing: summarizeClosing(settled, now),
    placed: { bets: placed.length, stake: cents(placed.reduce((a, b) => a + ownStake(b), 0)) },
  };
}

/** This week once it has a result, otherwise last week. */
export function defaultWeek(bets: Bet[], now: Date): Date {
  const thisWeek = periodStart("week", now);
  return weekRecap(bets, thisWeek, now.getTime()).settled.length ? thisWeek : shiftWeek(thisWeek, -1);
}

/** The Monday of the first week with a bet, so nobody pages back through empty years. */
export function firstWeek(bets: Bet[]): Date | null {
  const times = bets.filter((b) => !b.fromSampleData).flatMap((b) => [Date.parse(b.placedAt), betDay(b).getTime()]);
  return times.length ? periodStart("week", new Date(Math.min(...times))) : null;
}
