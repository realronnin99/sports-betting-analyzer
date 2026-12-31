import { createHash } from "node:crypto";
import { generateRequestDetails, generateVAPIDKeys } from "web-push";
import { HELLO, lockMessage, remindMessage, resultMessage, type AlertMessage, type AlertRequest, type PushAddress } from "../alerts";
import { settleBets, type GameResult } from "../results";
import { siteUrl } from "../site";
import type { Bet, LeagueId } from "../types";
import { getProvider } from "./index";
import { isLockable, question } from "../proven";
import { canProve, loadProven } from "./proven";
import { command } from "./redis";

/** Alerts need a database, final scores and real prices, just as proven records do. */
export const canAlert = canProve;

const KEY = "alerts:v1";
const VAPID = "alerts:keys";
/** One small database holds everyone, and each send reads all of them. */
const MAX_DEVICES = 2_000;
/** The app checks in on every visit, so a silent device has most likely stopped using it. */
const FORGET_MS = 90 * 86_400_000;
const MAX_TOLD = 200;

interface Device extends AlertRequest {
  /** Bets already announced, in case the phone still lists them as open. */
  told: string[];
  /** Picks they were already reminded to lock. */
  reminded?: string[];
  seen: string;
}

interface Keys { publicKey: string; privateKey: string }
let known: Keys | null = null;

/** Identifies this app to the notification services. Made once and kept in the database, never sent to a browser. */
async function vapidKeys(): Promise<Keys> {
  if (known) return known;
  let raw = await command("GET", VAPID);
  if (typeof raw !== "string") {
    // Two servers may start at once, and only the first pair is kept.
    await command("SET", VAPID, JSON.stringify(generateVAPIDKeys()), "NX");
    raw = await command("GET", VAPID);
  }
  return (known = JSON.parse(String(raw)) as Keys);
}
export const publicKey = async () => (await vapidKeys()).publicKey;

const idOf = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 32);

function parse(raw: unknown): Device | null {
  try {
    return typeof raw === "string" ? (JSON.parse(raw) as Device) : null;
  } catch {
    return null;
  }
}
const readDevice = async (id: string) => parse(await command("HGET", KEY, id));

async function allDevices(): Promise<[string, Device][]> {
  const raw = await command("HGETALL", KEY);
  if (!Array.isArray(raw)) return [];
  return Array.from({ length: raw.length / 2 }, (_, i) => [String(raw[i * 2]), parse(raw[i * 2 + 1])] as const).flatMap(([id, d]) => (d ? [[id, d]] : []));
}

/** Returns the notification service's answer. */
async function send(address: PushAddress, message: AlertMessage): Promise<number> {
  const { endpoint, headers, body } = generateRequestDetails(address, JSON.stringify(message), {
    TTL: 12 * 3600, urgency: "normal", vapidDetails: { subject: siteUrl().startsWith("https") ? siteUrl() : "https://example.com", ...(await vapidKeys()) },
  });
  const { "Content-Length": _length, ...rest } = headers as Record<string, string>;
  void _length;
  const response = await fetch(endpoint, { method: "POST", headers: Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, String(v)])), body: new Uint8Array(body!), redirect: "error", signal: AbortSignal.timeout(8_000) });
  return response.status;
}

/** One device failing must not stop the others. */
async function notify(id: string, address: PushAddress, message: AlertMessage): Promise<boolean> {
  try {
    const status = await send(address, message);
    if (status >= 200 && status < 300) return true;
    // The person uninstalled the app or blocked notifications.
    if (status === 404 || status === 410) await command("HDEL", KEY, id);
    else console.error(`A notification service answered ${status}`);
  } catch (e) {
    // Never logs the address: anyone holding it can send to that phone.
    console.error(`A notification couldn't be sent (${e instanceof Error ? e.name : "unknown"})`);
  }
  return false;
}

export type Saved = "ok" | "full" | "unreachable";

/** Adds or updates a device. A new one gets a first notification, which shows straight away whether alerts work. */
export async function saveDevice(request: AlertRequest, now: number, allowNew: () => Promise<boolean>): Promise<Saved> {
  const id = idOf(request.address.endpoint);
  const old = await readDevice(id);
  if (!old && (Number(await command("HLEN", KEY)) >= MAX_DEVICES || !(await allowNew()))) return "full";
  await command("HSET", KEY, id, JSON.stringify({ ...request, told: old?.told ?? [], ...(old?.reminded ? { reminded: old.reminded } : {}), seen: new Date(now).toISOString() } satisfies Device));
  if (old || (await notify(id, request.address, HELLO))) return "ok";
  await command("HDEL", KEY, id);
  return "unreachable";
}

export const removeDevice = (endpoint: string) => command("HDEL", KEY, idOf(endpoint));

const toBet = (p: AlertRequest["picks"][number]): Bet => ({ ...p, book: "", odds: -110, stake: 1, result: "pending" });

/** Runs a few at a time, so many devices don't open hundreds of connections at once. */
async function each<T>(list: T[], task: (item: T) => Promise<void>) {
  const left = [...list];
  await Promise.all(Array.from({ length: 10 }, async () => { for (let next = left.shift(); next; next = left.shift()) await task(next); }));
}

/** Tells people which bets have settled. Safe for anyone to call: each result is announced once. Returns how many were told. */
export async function sendResults(now: number): Promise<number> {
  // Overlapping runs could announce a result twice.
  if ((await command("SET", "alerts:busy", "1", "NX", "EX", 300)) !== "OK") return 0;
  const provider = getProvider();
  const days = new Map<string, Promise<GameResult[] | null>>();
  const load = (league: LeagueId, day: string) => {
    const key = `${league} ${day}`;
    const found = days.get(key) ?? provider.results!(league, day).catch(() => null);
    days.set(key, found);
    return found;
  };
  let told = 0;
  await each(await allDevices(), async ([id, device]) => {
    try {
      if (now - Date.parse(device.seen) > FORGET_MS) return void (await command("HDEL", KEY, id));
      const settled = (await settleBets(device.picks.filter((p) => !device.told.includes(p.id)).map(toBet), now, load)).filter((b) => b.result !== "pending");
      if (!settled.length) return;
      // The phone may have updated its list, or turned alerts off, while scores loaded.
      const latest = await readDevice(id);
      const news = settled.filter((b) => latest?.picks.some((p) => p.id === b.id));
      if (!latest || !news.length) return;
      await command("HSET", KEY, id, JSON.stringify({ ...latest, told: [...news.map((b) => b.id), ...latest.told].slice(0, MAX_TOLD) } satisfies Device));
      if (await notify(id, latest.address, resultMessage(news))) told++;
    } catch (e) {
      console.error(e instanceof Error ? e.message : "Alert failed");
    }
  });
  return told;
}

/** Reaches the next run on the schedule, or the last games of the night. */
const REMIND_MS = 7 * 3_600_000;

/** Reminds people with a proven record about picks that start soon and aren't locked. Each pick is mentioned once. Returns how many were told. */
export async function sendReminders(now: number): Promise<number> {
  if ((await command("SET", "alerts:reminding", "1", "NX", "EX", 300)) !== "OK") return 0;
  let told = 0;
  await each(await allDevices(), async ([id, device]) => {
    try {
      const soon = device.picks.filter((p) => p.startsAt && Date.parse(p.startsAt) <= now + REMIND_MS && isLockable(toBet(p), now) && !device.reminded?.includes(p.id));
      const record = device.record && soon.length ? await loadProven(device.record, now) : null;
      if (!record) return;
      const locked = new Set(record.picks.flatMap((p) => [p.id, question(p)]));
      const open = soon.filter((p) => !locked.has(p.id) && !locked.has(question(p)));
      // The phone may have changed its list, or turned reminders off, meanwhile.
      const latest = open.length ? await readDevice(id) : null;
      const news = latest?.record ? open.filter((b) => latest.picks.some((p) => p.id === b.id)) : [];
      if (!latest || !news.length) return;
      await command("HSET", KEY, id, JSON.stringify({ ...latest, reminded: [...news.map((p) => p.id), ...(latest.reminded ?? [])].slice(0, MAX_TOLD) } satisfies Device));
      if (await notify(id, latest.address, remindMessage(news))) told++;
    } catch (e) {
      console.error(e instanceof Error ? e.message : "Reminder failed");
    }
  });
  return told;
}

/** Tells followers about a newly locked pick, at most twice an hour per friend so a busy evening isn't a flood. */
export async function tellFollowers(recordId: string, name: string, pick: Bet): Promise<void> {
  try {
    const followers = (await allDevices()).filter(([, d]) => d.friends.includes(recordId));
    if (!followers.length || (await command("SET", `alerts:quiet:${recordId}`, "1", "NX", "EX", 1_800)) !== "OK") return;
    await each(followers, async ([id, d]) => { await notify(id, d.address, lockMessage(recordId, name, pick)); });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Alert failed");
  }
}

/** For tests. */
export const forgetKeys = () => { known = null; };
