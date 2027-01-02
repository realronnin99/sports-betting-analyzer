import { americanToDecimal, formatLine, isValidAmerican } from "./odds";
import { LEAGUES } from "./leagues";
import { parsePropPick, RESULT_LEAGUES } from "./results";
import { readPicks, type CheckPick, type PickPrice } from "./slip-check";
import type { Bet, LeagueId } from "./types";

/** This person's key to their own proven record. Only the id is public. */
export interface MyRecord {
  id: string;
  key: string;
  updatedAt: string;
}

export const isRecordId = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{24}$/.test(x);

export function isMyRecord(x: unknown): x is MyRecord {
  const r = x as MyRecord | null;
  return typeof r === "object" && r !== null && (r.id === "" || isRecordId(r.id)) && typeof r.key === "string" && typeof r.updatedAt === "string" && !Number.isNaN(Date.parse(r.updatedAt));
}

/** What anyone with the link can see. Every pick counts as one unit, and stakes are never sent. */
export interface ProvenRecord {
  name: string;
  createdAt: string;
  /** `placedAt` is when the server locked it. */
  picks: Bet[];
}

export const MAX_NAME = 24;
export const MAX_LOCKED = 1000;

export function readName(x: unknown): string | null {
  const name = typeof x === "string" ? x.replace(/[\p{C}\s]+/gu, " ").trim() : "";
  return name && name.length <= MAX_NAME ? name : null;
}

/** College basketball scores can only be read for two days, so a locked pick could stay open for good. */
const canLock = (league: LeagueId) => league !== "ncaab" && RESULT_LEAGUES.includes(league);

export interface LockRequest {
  id: string;
  odds: number;
  pick: CheckPick;
}

export function readLock(x: unknown): LockRequest | null {
  const r = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>;
  const pick = readPicks([r])?.[0];
  return pick && typeof r.id === "string" && r.id.length > 0 && r.id.length <= 64 && typeof r.odds === "number" && Number.isInteger(r.odds) && isValidAmerican(r.odds) && Math.abs(r.odds) <= 100_000 ? { id: r.id, odds: r.odds, pick } : null;
}

/** Whether a saved bet is a kind that can be locked. The server has the final say. */
export const isLockable = (b: Bet, now: number): boolean =>
  b.result === "pending" && !b.fromSampleData && ["Moneyline", "Spread", "Total", "Player prop"].includes(b.market) && canLock(b.league) && !(b.startsAt && Date.parse(b.startsAt) <= now);

/** Prices are up to a day old, so allow the best listed payout and a little more. */
const PAYOUT_ROOM = 1.05;

/** The same for both sides and every line of a bet. One lock per question, so nobody can take both sides or repeat a pick. */
export const question = (p: Pick<Bet, "league" | "event" | "market" | "selection" | "startsAt">) => {
  const prop = p.market === "Player prop" ? parsePropPick(p.selection) : null;
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return [p.league, p.event, p.startsAt, p.market, prop ? plain(prop.player) + plain(prop.stat) : ""].join("|");
};

/** The pick as it will be stored, or why it can't be. */
export function lockPick(record: ProvenRecord, { id, odds, pick }: LockRequest, price: PickPrice, now: number): Bet | string {
  if (!canLock(pick.league)) return `${LEAGUES[pick.league].label} can't be locked, because the app can't always check its results.`;
  if (record.picks.length >= MAX_LOCKED) return "This record is full.";
  if (!price.found) {
    if (price.why === "game") return "No upcoming game matches, or it has already started.";
    if (price.why === "wording") return "The app can't read this pick well enough to check its result.";
    if (price.why === "line" && price.line !== undefined) return `No sportsbook we follow has that exact line. Most are at ${pick.market === "Spread" ? formatLine(price.line) : price.line} right now, and only listed lines can be locked.`;
    return "No sportsbook we follow lists that right now, so it can't be checked.";
  }
  if (Date.parse(price.startsAt) <= now) return "That game has already started.";
  if (americanToDecimal(odds) > americanToDecimal(price.quotes[0].odds) * PAYOUT_ROOM) return "Those odds are better than any sportsbook we follow is offering, so they can't be locked.";
  const locked: Bet = { id, league: pick.league, event: price.event, market: pick.market, selection: pick.selection.trim(), book: "", odds, stake: 1, result: "pending", placedAt: new Date(now).toISOString(), startsAt: price.startsAt };
  if (record.picks.some((p) => question(p) === question(locked))) return "You already locked a pick on this. Each one can only be locked once.";
  return locked;
}
