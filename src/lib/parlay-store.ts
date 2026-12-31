"use client";

import { useSyncExternalStore } from "react";
import { createStore, notify, subscribe } from "./bet-store";
import type { BetDraft } from "./bet-link";
import { EMPTY, MAX_PARLAY, readParlay, samePrice, togglePick, type Parlay } from "./parlay";

/** Kept on this device only. It becomes a bet, and syncs, once it's tracked. */
const store = createStore("betorbit.parlay.v1", (raw): Parlay => {
  try {
    return raw ? readParlay(JSON.parse(raw)) : EMPTY;
  } catch {
    return EMPTY;
  }
});

/** What the last tap did, for the bar to say. */
let said = "";

export const useParlay = (): Parlay => useSyncExternalStore(subscribe, store.read, () => EMPTY);
export const useParlayMessage = (): string => useSyncExternalStore(subscribe, () => said, () => "");

function set(next: Parlay, message = "") {
  said = store.write(next) ? message : "This browser refused to save that.";
  notify();
}

export const isBuilding = () => store.read().isOn;
export const setBuilding = (isOn: boolean) => set({ ...store.read(), isOn });
export const removePick = (pick: BetDraft) => set({ ...store.read(), picks: store.read().picks.filter((p) => !samePrice(p, pick)) });
export const clearParlay = () => set(EMPTY);

const SAID = { added: "Added", removed: "Removed", swapped: "Changed to" } as const;
export function tapPick(pick: BetDraft) {
  const { picks, did } = togglePick(store.read().picks, pick, Date.now());
  set({ isOn: true, picks }, did === "full" ? `A parlay here holds up to ${MAX_PARLAY} picks.` : `${SAID[did]} ${pick.selection}`);
}
