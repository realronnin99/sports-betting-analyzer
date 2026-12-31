import { isRecordId, MAX_NAME } from "./proven";
import { summarize, type BetSummary } from "./bets";
import type { Bet } from "./types";

/** Someone whose proven record this person follows. */
export interface Friend {
  id: string;
  name: string;
}

export interface Friends {
  people: Friend[];
  updatedAt: string;
}

export const MAX_FRIENDS = 20;

export function isFriends(x: unknown): x is Friends {
  const f = x as Friends | null;
  return typeof f === "object" && f !== null && Array.isArray(f.people) && f.people.length <= MAX_FRIENDS && typeof f.updatedAt === "string" && !Number.isNaN(Date.parse(f.updatedAt)) &&
    f.people.every((p) => typeof p === "object" && p !== null && isRecordId(p.id) && typeof p.name === "string" && p.name.length > 0 && p.name.length <= MAX_NAME);
}

/** The record in a pasted link or message. */
export const findRecordId = (text: string): string | null => text.match(/\/record\/([0-9a-f]{24})(?![0-9a-f])/)?.[1] ?? null;

export type Tally = Pick<BetSummary, "won" | "lost" | "push" | "profit">;

/** What the Friends page needs from one record. */
export interface FriendRecord {
  id: string;
  name: string;
  won: number;
  lost: number;
  push: number;
  profit: number;
  /** Results of games in the last 7 and 30 days. */
  recent: Record<"week" | "month", Tally>;
  /** Picks whose games haven't started, soonest first. */
  open: Bet[];
}

export const isOpen = (pick: Bet, now: number): boolean => pick.result === "pending" && Date.parse(pick.startsAt ?? "") > now;

export const PERIODS = { week: "7 days", month: "30 days", all: "All time" } as const;
export type Period = keyof typeof PERIODS;

/** Results of picks whose games started in the last few days. */
export function tallySince(picks: Bet[], now: number, days: number): Tally {
  const { won, lost, push, profit } = summarize(picks.filter((p) => Date.parse(p.startsAt ?? p.placedAt) >= now - days * 86_400_000));
  return { won, lost, push, profit };
}

/** Most profit first. People level on profit share a rank, and those without results aren't ranked. */
export function rankFriends(records: FriendRecord[], period: Period): { ranked: { r: FriendRecord; rank: number; tally: Tally }[]; waiting: FriendRecord[] } {
  const rows = records.map((r) => ({ r, tally: period === "all" ? r : r.recent[period] }));
  const hasResults = ({ tally }: { tally: Tally }) => tally.won + tally.lost + tally.push > 0;
  const cents = (t: Tally) => Math.round(t.profit * 100);
  const sorted = rows.filter(hasResults).sort((x, y) => cents(y.tally) - cents(x.tally) || y.tally.won - x.tally.won || x.r.name.localeCompare(y.r.name));
  return {
    ranked: sorted.map((x) => ({ ...x, rank: 1 + sorted.filter((y) => cents(y.tally) > cents(x.tally)).length })),
    waiting: rows.filter((x) => !hasResults(x)).map((x) => x.r),
  };
}
