import { summarize } from "./bets";
import { americanToDecimal } from "./odds";
import type { Bet } from "./types";

/** Kinds of bets the mirror can take out of someone's history. */
export const HABITS = {
  parlays: { label: "Parlays", test: (b: Bet) => b.market === "Parlay" },
  props: { label: "Player props", test: (b: Bet) => b.market === "Player prop" },
  longshots: { label: "Long shots (+300 or more)", test: (b: Bet) => b.market !== "Parlay" && b.odds >= 300 },
  favorites: { label: "Heavy favorites (−200 or shorter)", test: (b: Bet) => b.odds <= -200 },
  big: { label: "Your biggest bets", test: (b: Bet, typical: number) => b.stake >= typical * 2 },
} as const;
export type Habit = keyof typeof HABITS;
export const HABIT_IDS = Object.keys(HABITS) as Habit[];

/** Fewer than this says nothing about a habit. */
export const MIN_HABIT_BETS = 3;
export const MIN_MIRROR_BETS = 10;

const cents = (x: number) => Math.round(x * 100) / 100 || 0;

/** Bonus bets are left out: they weren't a choice about someone's own money. */
export const mirrorBets = (bets: Bet[]) => bets.filter((b) => b.result !== "pending" && !b.fromSampleData && !b.isBonus);

export function typicalStake(bets: Bet[]): number {
  const s = bets.map((b) => b.stake).sort((x, y) => x - y);
  return s.length ? (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2 : 0;
}

export interface Reflection {
  profit: number;
  staked: number;
  bets: number;
}

/** The same history without some habits and, if `flat`, with the same total spread evenly over what's left. */
export function reflect(bets: Bet[], without: ReadonlySet<Habit>, flat: boolean): Reflection {
  const typical = typicalStake(bets);
  const left = bets.filter((b) => ![...without].some((h) => HABITS[h].test(b, typical)));
  const s = summarize(left);
  if (!flat || !left.length) return { profit: s.profit, staked: s.staked, bets: left.length };
  const each = s.staked / left.length;
  const profit = left.reduce((sum, b) => sum + (b.result === "won" ? each * (americanToDecimal(b.odds) - 1) : b.result === "lost" ? -each : 0), 0);
  return { profit: cents(profit), staked: s.staked, bets: left.length };
}

export interface HabitEffect {
  habit: Habit;
  bets: number;
  /** What those bets made or lost. */
  profit: number;
}

/** Habits with enough bets to mention, costliest first. A habit covering every bet has nothing to compare with. */
export function habitEffects(bets: Bet[]): HabitEffect[] {
  const typical = typicalStake(bets);
  return HABIT_IDS.map((habit) => {
    const mine = bets.filter((b) => HABITS[habit].test(b, typical));
    return { habit, bets: mine.length, profit: summarize(mine).profit };
  }).filter((h) => h.bets >= MIN_HABIT_BETS && h.bets < bets.length).sort((x, y) => x.profit - y.profit);
}
