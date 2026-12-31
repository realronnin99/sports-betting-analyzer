import { ownStake } from "./bets";
import type { Bet } from "./types";

export interface SpendingLimit {
  amount: number;
  period: "week" | "month";
  updatedAt: string;
}

export function isLimit(x: unknown): x is SpendingLimit {
  if (typeof x !== "object" || x === null) return false;
  const l = x as Record<string, unknown>;
  // An amount of 0 records that the limit was turned off, so other devices follow.
  return typeof l.amount === "number" && Number.isFinite(l.amount) && l.amount >= 0 && (l.period === "week" || l.period === "month") && typeof l.updatedAt === "string" && !Number.isNaN(Date.parse(l.updatedAt));
}

/** Weeks start on Monday, in the person's own time zone. */
export function periodStart(period: SpendingLimit["period"], now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "month") start.setDate(1);
  else start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/** Total staked this period, whatever the results: winnings don't free up more to bet. Bonus bets aren't spending. */
export function staked(bets: Bet[], period: SpendingLimit["period"], now: Date, exceptId?: string): number {
  const from = periodStart(period, now).getTime();
  const total = bets.filter((b) => !b.fromSampleData && b.id !== exceptId && Date.parse(b.placedAt) >= from).reduce((a, b) => a + ownStake(b), 0);
  return Math.round(total * 100) / 100;
}

export type LimitLevel = "ok" | "near" | "over";
export const limitLevel = (used: number, amount: number): LimitLevel => (used > amount ? "over" : used >= amount * 0.8 ? "near" : "ok");
