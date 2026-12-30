"use client";

import { useSyncExternalStore } from "react";
import { createStore, notify, parseBets, subscribe } from "./bet-store";
import type { Bet } from "./types";
import { recordPicks, type ValuePick } from "./value";

/** The best-value record, kept apart from the person's own bets and never synced. */
const store = createStore("betorbit.value.v1", parseBets);

export const useValueRecord = (): Bet[] | null => useSyncExternalStore<Bet[] | null>(subscribe, store.read, () => null);

export function saveNewPicks(picks: ValuePick[]) {
  const before = store.read();
  const after = recordPicks(before, picks, Date.now());
  if (after !== before && store.write(after)) notify();
}

export function saveGrades(graded: Bet[]) {
  const byId = new Map(graded.map((b) => [b.id, b]));
  if (store.write(store.read().map((b) => (b.result === "pending" ? byId.get(b.id) ?? b : b)))) notify();
}
