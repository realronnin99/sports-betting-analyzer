"use client";

import { useSyncExternalStore } from "react";
import { isBet } from "./bets";
import type { Bet } from "./types";

/**
 * Bets live in this browser's localStorage. To sync across devices, replace
 * read/write here with calls to a backend; nothing else needs to change.
 */
const KEY = "linescope.bets.v1";
const listeners = new Set<() => void>();
const NONE: Bet[] = [];
let cache: { raw: string | null; bets: Bet[] } = { raw: null, bets: NONE };

export function parseBets(raw: string | null): Bet[] {
  if (!raw) return NONE;
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isBet) : NONE;
  } catch {
    return NONE;
  }
}

function read(): Bet[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return cache.bets; // storage blocked: keep this visit's bets in memory
  }
  if (raw !== cache.raw) cache = { raw, bets: parseBets(raw) };
  return cache.bets;
}

/** Returns false when the browser refused to store the change. */
function write(bets: Bet[]): boolean {
  try {
    const raw = JSON.stringify(bets);
    localStorage.setItem(KEY, raw);
    cache = { raw, bets };
  } catch {
    return false;
  }
  listeners.forEach((l) => l());
  return true;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** null while the page is still loading. */
export function useBets(): Bet[] | null {
  return useSyncExternalStore<Bet[] | null>(subscribe, read, () => null);
}

export const saveBet = (bet: Bet) => {
  const bets = read();
  return write(bets.some((b) => b.id === bet.id) ? bets.map((b) => (b.id === bet.id ? bet : b)) : [bet, ...bets]);
};
export const deleteBet = (id: string) => write(read().filter((b) => b.id !== id));

/** Adds bets from a backup, keeping what's here when ids match. Returns how many were added, or null if saving failed. */
export function importBets(incoming: Bet[]): number | null {
  const bets = read();
  const seen = new Set(bets.map((b) => b.id));
  const added = incoming.filter((b) => !seen.has(b.id) && seen.add(b.id));
  return write([...bets, ...added]) ? added.length : null;
}
