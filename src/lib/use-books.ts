"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { notify, saveBookChoice, subscribe, useBookChoice } from "./bet-store";
import { BOOKS_COOKIE, readBooks, writeBooks } from "./books";

const read = () => document.cookie.split("; ").find((c) => c.startsWith(`${BOOKS_COOKIE}=`))?.slice(BOOKS_COOKIE.length + 1) ?? "";
const useCookie = () => useSyncExternalStore(subscribe, read, () => null);

/** Null while the page loads. */
export function useMyBooks(): string[] | null {
  const value = useCookie();
  return useMemo(() => (value === null ? null : readBooks(value)), [value]);
}

/** The server sets the cookie, because Safari deletes ones set by a page after a week. Returns false if it wasn't kept. */
async function saveCookie(books: string[]): Promise<boolean> {
  try {
    const response = await fetch("/api/books", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ books }), signal: AbortSignal.timeout(10_000) });
    return response.ok && read() === writeBooks(books);
  } catch {
    return false;
  }
}

export async function saveMyBooks(names: string[]): Promise<boolean> {
  if (!(await saveCookie(names))) return false;
  // If only this part fails, the choice still works here but isn't shared.
  if (!saveBookChoice(readBooks(writeBooks(names)))) notify();
  return true;
}

/** Older than any choice made since devices began sharing them. */
const BEFORE_SYNC = "2026-12-31T00:00:00.000Z";

/** Copies a choice made on another device into this one's cookie, and restores a cookie the browser has dropped. */
export function BooksAgent() {
  const cookie = useCookie();
  const choice = useBookChoice();
  const router = useRouter();
  useEffect(() => {
    if (cookie === null) return;
    if (!choice) {
      if (cookie) saveBookChoice(readBooks(cookie), BEFORE_SYNC);
    } else if (writeBooks(choice.books) !== cookie) {
      void saveCookie(choice.books).then((ok) => { if (ok) { notify(); router.refresh(); } });
    }
  }, [cookie, choice, router]);
  return null;
}
