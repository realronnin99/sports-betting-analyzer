"use client";

import { useSyncExternalStore } from "react";
import { createStore, notify, subscribe } from "./bet-store";
import { addTo, isUpcoming, readWatch, type Watch } from "./watches";

const NONE: Watch[] = [];
/** Kept on this device, like alerts themselves. */
const store = createStore("betorbit.watches.v1", (raw): Watch[] => {
  try {
    const x: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(x) ? x.flatMap((w) => readWatch(w) ?? []) : NONE;
  } catch {
    return NONE;
  }
});

export const readWatches = store.read;
/** Null while the page loads. */
export const useWatches = (): Watch[] | null => useSyncExternalStore<Watch[] | null>(subscribe, store.read, () => null);

export function addWatch(watch: Watch): "ok" | "started" | "full" | "refused" {
  if (!isUpcoming(watch, Date.now())) return "started";
  const next = addTo(store.read(), watch, Date.now());
  if (!next) return "full";
  if (!store.write(next)) return "refused";
  notify();
  return "ok";
}
export function removeWatch(id: string) {
  store.write(store.read().filter((w) => w.id !== id));
  notify();
}

/** Whether the next price tapped sets an alert. Ends when the page is closed. */
let choosing = false;
export const isChoosing = () => choosing;
export const useChoosing = (): boolean => useSyncExternalStore(subscribe, isChoosing, () => false);
export function setChoosing(isOn: boolean) {
  if (choosing === isOn) return;
  choosing = isOn;
  notify();
}
