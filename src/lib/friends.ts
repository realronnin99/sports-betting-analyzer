import { isRecordId, MAX_NAME } from "./proven";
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

/** What the Friends page needs from one record. */
export interface FriendRecord {
  id: string;
  name: string;
  won: number;
  lost: number;
  push: number;
  profit: number;
  /** Picks whose games haven't started, soonest first. */
  open: Bet[];
}

export const isOpen = (pick: Bet, now: number): boolean => pick.result === "pending" && Date.parse(pick.startsAt ?? "") > now;
