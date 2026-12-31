"use client";

import { useSyncExternalStore } from "react";
import { isBet } from "./bets";
import { isBookChoice, type BookChoice } from "./books";
import { isFollows, MAX_FOLLOWS, toggleTeam, type Follows, type TeamRef } from "./follows";
import { isFriends, MAX_FRIENDS, type Friend, type Friends } from "./friends";
import { isLimit, type SpendingLimit } from "./limits";
import { isMyRecord, MAX_NAME, type MyRecord } from "./proven";
import { canonical, mergeDocs, readDeleted, stampAuto, type SyncDoc } from "./sync-doc";
import type { Bet } from "./types";

/** Bets and settings live in this browser's localStorage; sync.ts can share them between devices. */
const listeners = new Set<() => void>();
/** Called after changes made on this device, but not after changes that arrive by sync. */
const localChange = new Set<() => void>();

export function createStore<T>(key: string, parse: (raw: string | null) => T) {
  let cache: { raw: string | null; value: T } = { raw: null, value: parse(null) };
  const read = (): T => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return cache.value; // storage blocked: keep this visit's data in memory
    }
    if (raw !== cache.raw) cache = { raw, value: parse(raw) };
    return cache.value;
  };
  /** Returns false when the browser refused to store the change. */
  const write = (value: T): boolean => {
    try {
      const raw = value === null ? null : JSON.stringify(value);
      if (raw === null) localStorage.removeItem(key);
      else localStorage.setItem(key, raw);
      cache = { raw, value };
      return true;
    } catch {
      return false;
    }
  };
  return { read, write };
}

const json = (raw: string | null): unknown => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function parseBets(raw: string | null): Bet[] {
  const data = json(raw);
  return Array.isArray(data) ? data.filter(isBet) : [];
}

const betStore = createStore("linescope.bets.v1", parseBets);
const deletedStore = createStore("linescope.deleted.v1", (raw) => readDeleted(json(raw)));
const limitStore = createStore("linescope.limit.v1", (raw): SpendingLimit | null => { const x = json(raw); return isLimit(x) ? x : null; });
const followStore = createStore("betorbit.follows.v1", (raw): Follows | null => { const x = json(raw); return isFollows(x) ? x : null; });
const recordStore = createStore("betorbit.record.v1", (raw): MyRecord | null => { const x = json(raw); return isMyRecord(x) ? x : null; });
const friendStore = createStore("betorbit.friends.v1", (raw): Friends | null => { const x = json(raw); return isFriends(x) ? x : null; });
const bookStore = createStore("betorbit.books.v1", (raw): BookChoice | null => { const x = json(raw); return isBookChoice(x) ? x : null; });
export const codeStore = createStore("linescope.sync.v1", (raw): string | null => { const x = json(raw); return typeof x === "string" ? x : null; });

export const notify = () => listeners.forEach((l) => l());
function changed(ok: boolean) {
  if (ok) {
    notify();
    localChange.forEach((l) => l());
  }
  return ok;
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
export function onLocalChange(listener: () => void) {
  localChange.add(listener);
  return () => { localChange.delete(listener); };
}

const NO_TEAMS: TeamRef[] = [];
const NOBODY: Friend[] = [];
/** null while the page is still loading. */
export const useBets = (): Bet[] | null => useSyncExternalStore<Bet[] | null>(subscribe, betStore.read, () => null);
export const useLimit = (): SpendingLimit | null => useSyncExternalStore(subscribe, limitStore.read, () => null);
/** null while the page is still loading. */
export const useFollows = (): TeamRef[] | null => useSyncExternalStore<TeamRef[] | null>(subscribe, () => followStore.read()?.teams ?? NO_TEAMS, () => null);
/** null while the page is still loading. */
export const useFriends = (): Friend[] | null => useSyncExternalStore<Friend[] | null>(subscribe, () => friendStore.read()?.people ?? NOBODY, () => null);
export const useMyRecord = (): MyRecord | null => useSyncExternalStore(subscribe, recordStore.read, () => null);
export const useSyncCode = (): string | null => useSyncExternalStore(subscribe, codeStore.read, () => null);

const now = () => new Date().toISOString();

export const saveBet = (bet: Bet) => putBet({ ...bet, updatedAt: now() });
function putBet(next: Bet) {
  const bets = betStore.read();
  return changed(betStore.write(bets.some((b) => b.id === next.id) ? bets.map((b) => (b.id === next.id ? next : b)) : [next, ...bets]));
}
/** For changes the app makes by itself. Touches only the given fields of the bet as it's stored now. */
export const patchBet = (id: string, patch: Partial<Bet>): boolean => {
  const bet = betStore.read().find((b) => b.id === id);
  return bet ? putBet({ ...bet, ...patch, updatedAt: stampAuto(bet) }) : false;
};
/** Stores a result found by the app, unless the bet was settled or deleted meanwhile. */
export const saveSettled = ({ id, result, legs, settledAt, settledBy }: Bet): boolean =>
  betStore.read().some((b) => b.id === id && b.result === "pending") && patchBet(id, { result, legs, settledAt, settledBy });
export const deleteBet = (id: string) =>
  changed(deletedStore.write({ ...deletedStore.read(), [id]: now() }) && betStore.write(betStore.read().filter((b) => b.id !== id)));

export const saveLimit = (amount: number, period: SpendingLimit["period"]) => changed(limitStore.write({ amount, period, updatedAt: now() }));

/** Follows or unfollows. Returns false when it couldn't be saved. */
export function toggleFollow(team: TeamRef): boolean {
  const teams = toggleTeam(followStore.read()?.teams ?? NO_TEAMS, team);
  return teams.length <= MAX_FOLLOWS && changed(followStore.write({ teams, updatedAt: now() }));
}

/** Returns false when it couldn't be saved. */
export function followFriend({ id, name }: Friend): boolean {
  // A name that's too long would make the whole list unreadable later.
  const people = [{ id, name: name.slice(0, MAX_NAME) }, ...(friendStore.read()?.people ?? NOBODY).filter((f) => f.id !== id)];
  return people.length <= MAX_FRIENDS && changed(friendStore.write({ people, updatedAt: now() }));
}
export const unfollowFriend = (id: string): boolean => changed(friendStore.write({ people: (friendStore.read()?.people ?? NOBODY).filter((f) => f.id !== id), updatedAt: now() }));

/** Null until someone picks. */
export const useBookChoice = (): BookChoice | null => useSyncExternalStore(subscribe, bookStore.read, () => null);
export const saveBookChoice = (books: string[], updatedAt = now()) => changed(bookStore.write({ books, updatedAt }));

/** An empty id means it was deleted, so other devices forget it too. */
export const saveMyRecord = (record: Omit<MyRecord, "updatedAt"> | null) => changed(recordStore.write({ ...(record ?? { id: "", key: "" }), updatedAt: now() }));

/** Adds bets from a backup, keeping what's here when ids match. Returns how many were added, or null if saving failed. */
export function importBets(incoming: Bet[]): number | null {
  const bets = betStore.read();
  const seen = new Set(bets.map((b) => b.id));
  // Stamped as new, so restoring a bet outranks having deleted it.
  const added = incoming.filter((b) => !seen.has(b.id) && seen.add(b.id)).map((b) => ({ ...b, updatedAt: now() }));
  return changed(betStore.write([...bets, ...added])) ? added.length : null;
}

export const readLocal = (): SyncDoc => ({ bets: betStore.read(), deleted: deletedStore.read(), limit: limitStore.read(), follows: followStore.read(), record: recordStore.read(), friends: friendStore.read(), books: bookStore.read() });

/** Folds in another device's copy and returns the result. Throws if the browser won't store it. */
export function mergeLocal(remote: SyncDoc): SyncDoc {
  const local = readLocal();
  const merged = mergeDocs(local, remote);
  if (canonical(merged) !== canonical(local)) {
    if (!(betStore.write(merged.bets) && deletedStore.write(merged.deleted) && limitStore.write(merged.limit) && followStore.write(merged.follows) && recordStore.write(merged.record) && friendStore.write(merged.friends) && bookStore.write(merged.books))) throw new Error("This browser refused to save the synced bets");
    notify();
  }
  return merged;
}
