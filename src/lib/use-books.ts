"use client";

import { useMemo, useSyncExternalStore } from "react";
import { notify, subscribe } from "./bet-store";
import { BOOKS_COOKIE, readBooks, writeBooks } from "./books";

const read = () => document.cookie.split("; ").find((c) => c.startsWith(`${BOOKS_COOKIE}=`))?.slice(BOOKS_COOKIE.length + 1) ?? "";

/** Null while the page loads. */
export function useMyBooks(): string[] | null {
  const value = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => (value === null ? null : readBooks(value)), [value]);
}

/** The server sets the cookie, because Safari deletes ones set by a page after a week. Returns false if it wasn't kept. */
export async function saveMyBooks(names: string[]): Promise<boolean> {
  try {
    const response = await fetch("/api/books", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ books: names }), signal: AbortSignal.timeout(10_000) });
    notify();
    return response.ok && read() === writeBooks(names);
  } catch {
    return false;
  }
}
