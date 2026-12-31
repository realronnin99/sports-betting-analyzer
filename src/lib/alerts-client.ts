"use client";

import { toAlertPicks, type AlertRequest } from "./alerts";
import { createStore, notify } from "./bet-store";
import type { Friend } from "./friends";
import type { Bet } from "./types";
import { isUpcoming, type Watch } from "./watches";

/** What this device last told the server, and when, or null while alerts are off. Not synced: each device decides for itself. */
export const alertStore = createStore("betorbit.alerts.v1", (raw): { sent: string; at: number } | null => {
  try {
    const x = raw ? (JSON.parse(raw) as { sent?: unknown; at?: unknown } | null) : null;
    return typeof x?.sent === "string" && typeof x.at === "number" ? { sent: x.sent, at: x.at } : null;
  } catch {
    return null;
  }
});
const remember = (value: { sent: string; at: number } | null) => { alertStore.write(value); notify(); };

export const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isBlocked = () => canPush() && Notification.permission === "denied";

const OFFLINE = "Alerts can't be reached right now. Try again in a minute.";
/** Says "still here" even when nothing changed, because silent devices are forgotten. */
const CHECK_IN_MS = 7 * 86_400_000;

async function call(method: "GET" | "POST" | "DELETE", body?: unknown): Promise<{ key?: string; error?: string }> {
  try {
    const response = await fetch("/api/alerts", { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20_000) });
    const data = (await response.json()) as { key?: string; error?: string };
    return response.ok ? data : { error: data.error ?? OFFLINE };
  } catch {
    return { error: OFFLINE };
  }
}

/** What alerts are about. `record` is set when the person wants reminders to lock picks. */
export interface AlertTopics { bets: Bet[]; friends: Friend[]; record?: string; watches: Watch[]; books: string[] }
type Wanted = Omit<AlertRequest, "address">;
function wanted({ bets, friends, record, watches, books }: AlertTopics): Wanted {
  const waiting = watches.filter((w) => isUpcoming(w, Date.now()));
  // Sportsbooks are only sent when a price alert needs them.
  return { picks: toAlertPicks(bets), friends: friends.map((f) => f.id), ...(record ? { record } : {}), ...(waiting.length ? { watches: waiting, books } : {}) };
}

/** On unless it was switched off on this device. */
export const remindStore = createStore("betorbit.remind.v1", (raw) => raw !== "false");
export const setReminders = (isOn: boolean) => { remindStore.write(isOn); notify(); };

async function subscription(): Promise<PushSubscription> {
  const { key, error } = await call("GET");
  if (!key) throw new Error(error ?? OFFLINE);
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  const bytes = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const options = { userVisibleOnly: true, applicationServerKey: bytes };
  try {
    return await pushManager.subscribe(options);
  } catch {
    // An old subscription made with another key has to go first.
    await (await pushManager.getSubscription())?.unsubscribe();
    return pushManager.subscribe(options);
  }
}

/** Call it straight from a tap: phones only show their permission question then. Returns a problem, or null. */
export async function turnOnAlerts(topics: AlertTopics): Promise<string | null> {
  if ((await Notification.requestPermission()) !== "granted") return "Your phone didn't allow notifications. You can allow them in its settings.";
  try {
    const list = wanted(topics);
    const { error } = await call("POST", { address: (await subscription()).toJSON(), ...list });
    if (error) return error;
    remember({ sent: JSON.stringify(list), at: Date.now() });
    return null;
  } catch (e) {
    return e instanceof Error && e.message === OFFLINE ? OFFLINE : "This browser couldn't turn on alerts. Try again in a minute.";
  }
}

const current = async () => (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription() ?? null;

export async function turnOffAlerts(): Promise<string | null> {
  const address = await current().catch(() => null);
  if (address) {
    const { error } = await call("DELETE", address.toJSON());
    // Stays on, so trying again really deletes what's stored.
    if (error) return error;
    await address.unsubscribe().catch(() => false);
  }
  remember(null);
  return null;
}

/** Keeps the server's list current. Returns whether the server has the latest one. */
export async function updateAlerts(topics: AlertTopics): Promise<boolean> {
  const state = alertStore.read();
  if (!state || !canPush()) return false;
  if (Notification.permission !== "granted") {
    remember(null);
    return false;
  }
  const list = wanted(topics);
  const sent = JSON.stringify(list);
  if (sent === state.sent && Date.now() - state.at < CHECK_IN_MS) return true;
  try {
    // Phones can drop a subscription, and asking again renews it without a question.
    const address = (await current()) ?? (await subscription());
    const { error } = await call("POST", { address: address.toJSON(), ...list });
    if (!error && alertStore.read()) remember({ sent, at: Date.now() });
    return !error;
  } catch {
    // Tried again at the next change or visit.
    return false;
  }
}
