import { isBet } from "./bets";
import { isBookChoice, type BookChoice } from "./books";
import { isFollows, type Follows } from "./follows";
import { isFriends, type Friends } from "./friends";
import { isLimit, type SpendingLimit } from "./limits";
import { isMyRecord, type MyRecord } from "./proven";
import type { Bet } from "./types";

/** Everything one person's devices share. */
export interface SyncDoc {
  bets: Bet[];
  /** Deleted bet ids and when, so another device's copy doesn't bring them back. */
  deleted: Record<string, string>;
  limit: SpendingLimit | null;
  follows: Follows | null;
  record: MyRecord | null;
  friends: Friends | null;
  books: BookChoice | null;
}

/** Validates data from storage, another device or a server. */
export function readDoc(x: unknown): SyncDoc {
  const d = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>;
  return {
    bets: Array.isArray(d.bets) ? d.bets.filter(isBet) : [],
    deleted: readDeleted(d.deleted),
    limit: isLimit(d.limit) ? d.limit : null,
    follows: isFollows(d.follows) ? d.follows : null,
    record: isMyRecord(d.record) ? d.record : null,
    friends: isFriends(d.friends) ? d.friends : null,
    books: isBookChoice(d.books) ? d.books : null,
  };
}

export function readDeleted(x: unknown): Record<string, string> {
  if (typeof x !== "object" || x === null) return {};
  return Object.fromEntries(Object.entries(x).filter((e): e is [string, string] => typeof e[1] === "string" && !Number.isNaN(Date.parse(e[1]))));
}

/** The same text for the same content, whatever the order of its keys. */
export function canonical(x: unknown): string {
  return JSON.stringify(x, (_, v: unknown) =>
    typeof v === "object" && v !== null && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
}

/**
 * Stamps a change the app made by itself just after the version it was based
 * on, so it never outranks something the person did on another device.
 */
export const stampAuto = (b: Bet): string => new Date(time(b) + 1).toISOString();

const time = (b: Bet) => Date.parse(b.updatedAt ?? b.placedAt);

const newest = <T extends { updatedAt: string }>(a: T | null, b: T | null): T | null =>
  [a, b].filter((x) => x !== null).sort((x, y) => Date.parse(y.updatedAt) - Date.parse(x.updatedAt) || (canonical(x) > canonical(y) ? -1 : 1))[0] ?? null;

/** The latest change to each bet wins. Gives the same answer on every device, in either order. */
export function mergeDocs(a: SyncDoc, b: SyncDoc): SyncDoc {
  const deleted = { ...a.deleted };
  for (const [id, at] of Object.entries(b.deleted)) if (!deleted[id] || Date.parse(at) > Date.parse(deleted[id])) deleted[id] = at;
  const bets = new Map<string, Bet>();
  for (const bet of [...a.bets, ...b.bets]) {
    const other = bets.get(bet.id);
    if (!other || time(bet) > time(other) || (time(bet) === time(other) && canonical(bet) > canonical(other))) bets.set(bet.id, bet);
  }
  for (const [id, at] of Object.entries(deleted)) {
    const bet = bets.get(id);
    if (!bet) continue;
    if (time(bet) > Date.parse(at)) delete deleted[id];
    else bets.delete(id);
  }
  return {
    bets: [...bets.values()].sort((x, y) => Date.parse(y.placedAt) - Date.parse(x.placedAt) || (x.id < y.id ? -1 : 1)),
    deleted,
    limit: newest(a.limit, b.limit),
    follows: newest(a.follows, b.follows),
    record: newest(a.record, b.record),
    friends: newest(a.friends, b.friends),
    books: newest(a.books, b.books),
  };
}
