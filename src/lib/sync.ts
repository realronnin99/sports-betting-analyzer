"use client";

import { useSyncExternalStore } from "react";
import { codeStore, mergeLocal, notify, onLocalChange, subscribe } from "./bet-store";
import { deriveKeys, newCode, open, parseCode, seal, type SyncKeys } from "./sync-crypto";
import { canonical, readDoc } from "./sync-doc";

export type SyncState = { status: "idle" | "syncing" | "synced" | "error"; at?: number; message?: string };
let state: SyncState = { status: "idle" };
const IDLE: SyncState = { status: "idle" };
const set = (next: SyncState) => { state = next; notify(); };
export const useSyncState = () => useSyncExternalStore(subscribe, () => state, () => IDLE);

class SyncError extends Error {}
const OFFLINE = "Couldn't reach sync. Your bets are safe here, and it'll try again.";

async function call(method: "GET" | "PUT" | "DELETE", keys: SyncKeys, body?: unknown) {
  let response: Response;
  try {
    response = await fetch("/api/sync", { method, headers: { "x-sync-id": keys.id, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new SyncError(OFFLINE);
  }
  if (response.status === 409) return null;
  if (response.status === 413) throw new SyncError("There are too many bets to sync. They're still saved on this device.");
  if (!response.ok) throw new SyncError(OFFLINE);
  return (await response.json()) as { version: number; data: string | null };
}

/** Starting creates the stored copy; joining and syncing need it to exist. */
async function exchange(code: string, why: "start" | "join" | "sync") {
  const keys = await deriveKeys(code);
  for (let attempt = 0; attempt < 4; attempt++) {
    const stored = (await call("GET", keys))!;
    if (why !== "start" && !stored.data) throw new SyncError("missing");
    let remote = readDoc(null);
    if (stored.data) {
      try {
        remote = readDoc(await open(stored.data, keys.key));
      } catch {
        throw new SyncError("The synced copy couldn't be opened, so nothing was changed.");
      }
    }
    // Turned off or switched while this was on its way: leave the bets alone.
    if (why === "sync" && codeStore.read() !== code) return;
    const merged = mergeLocal(remote);
    if (stored.data && canonical(merged) === canonical(remote)) return;
    if (await call("PUT", keys, { version: stored.version, data: await seal(merged, keys.key) })) return;
    // Another device wrote first: read its copy and merge again.
  }
  throw new SyncError("Another device is syncing right now. It'll try again.");
}

let running: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  const code = codeStore.read();
  if (!code) return Promise.resolve();
  running = (async () => {
    set({ ...state, status: "syncing" });
    try {
      do {
        again = false;
        await exchange(code, "sync");
      } while (again && codeStore.read() === code);
      if (codeStore.read() === code) set({ status: "synced", at: Date.now() });
    } catch (e) {
      const message = e instanceof SyncError ? e.message : "Sync didn't work this time. Your bets are safe here.";
      if (message === "missing") {
        // Deleted from another device. Re-uploading would undo that.
        codeStore.write(null);
        set({ status: "error", message: "The synced copy was deleted, so sync is off. Your bets are still on this device." });
      } else set({ status: "error", at: state.at, message });
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Each returns an error message, or null when it worked. */
async function attempt(task: () => Promise<void>, missing = OFFLINE): Promise<string | null> {
  try {
    await task();
    return null;
  } catch (e) {
    if (!(e instanceof SyncError)) return "This browser couldn't do that. Update it and try again.";
    return e.message === "missing" ? missing : e.message;
  }
}

export const startSync = () => attempt(async () => {
  const code = newCode();
  await exchange(code, "start");
  if (!codeStore.write(code)) throw new SyncError("This browser refused to save the code.");
  set({ status: "synced", at: Date.now() });
});

export const joinSync = (text: string) => attempt(async () => {
  const code = parseCode(text);
  if (!code) throw new SyncError("That code isn't complete. It has 24 letters and numbers.");
  await exchange(code, "join");
  if (!codeStore.write(code)) throw new SyncError("This browser refused to save the code.");
  set({ status: "synced", at: Date.now() });
}, "Nothing is stored under that code. Check it for typos.");

export function leaveSync() {
  codeStore.write(null);
  set({ status: "idle" });
}

export const deleteSynced = () => attempt(async () => {
  const code = codeStore.read();
  if (code) await call("DELETE", await deriveKeys(code));
  leaveSync();
});

/** Syncs on arrival, on return to the app, and shortly after each change. */
export function watchSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => void syncNow(), 1200); };
  const onVisible = () => { if (document.visibilityState === "visible") void syncNow(); };
  void syncNow();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", onVisible);
  const off = onLocalChange(() => { if (codeStore.read()) soon(); });
  return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("online", onVisible); off(); };
}
