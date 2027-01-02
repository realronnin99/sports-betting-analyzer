import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { command, hasStorage } from "../redis";

const running = new Map<string, Promise<unknown>>();

/** Visitors who need the same thing at the same moment share one request, so it's paid for once. */
export function once<T>(name: string, task: () => Promise<T>): Promise<T> {
  const current = running.get(name) as Promise<T> | undefined;
  if (current) return current;
  const started = task().finally(() => running.delete(name));
  running.set(name, started);
  return started;
}

/**
 * Downloads this server already has. The host counts every read of its shared
 * cache by size, and a page needs several megabytes of prices, so most visits
 * must be answered from here.
 */
const memory = new Map<string, { until: number; value: unknown }>();
const MEMORY_MS = 3_600_000;
const MAX_IN_MEMORY = 150;

function remember(name: string, value: unknown) {
  memory.delete(name);
  for (const [key, { until }] of memory) if (memory.size >= MAX_IN_MEMORY || until < Date.now()) memory.delete(key);
  memory.set(name, { until: Date.now() + MEMORY_MS, value });
}

/** As long as prices are ever needed, since checks can be a week apart. */
const COPY_SECONDS = 9 * 86_400;
const KEEP_SECONDS = 2 * 86_400;
/** Longer than any download may take, retries included, in case a server stops halfway. */
const CLAIM_SECONDS = 90;
const WAIT_MS = 15_000;
/** The host writes to the shared cache in the background, so a new copy may take a moment to appear. */
const SETTLE_MS = 2_500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Storage only prevents double payments, so it must never hold a page up for long. */
const quick = (...args: (string | number)[]) =>
  Promise.race([command(...args), new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Storage is slow")), 1_500))]);

const hashed = (name: string) => createHash("sha256").update(name).digest("hex").slice(0, 32);
const copyKey = (name: string) => `copy:v1:${hashed(name)}`;

/** Prices repeat the same words thousands of times, so they shrink to a fraction of their size. */
const pack = async (value: unknown) => (await promisify(gzip)(JSON.stringify(value))).toString("base64");

/** The saved copy in our own storage, which still works when the host's free cache has run out. */
async function readCopy(name: string): Promise<{ value: unknown } | null> {
  const text = await quick("GET", copyKey(name));
  if (typeof text !== "string") return null;
  try {
    return { value: JSON.parse((await promisify(gunzip)(Buffer.from(text, "base64"))).toString()) };
  } catch {
    return null; // damaged: load it again
  }
}

async function saveCopy(name: string, value: unknown) {
  // Saving may take longer than reading, and nobody waits for it twice.
  if (value !== undefined) await command("SET", copyKey(name), await pack(value), "EX", COPY_SECONDS).catch(() => {});
}

interface Options {
  /** False for free downloads, which needn't wait for another server's. */
  isPaid?: boolean;
}

/**
 * Like `once`, but across every server the host is running, and remembered.
 * The first to ask claims the download and the others wait for its copy.
 * `name` must change whenever new data should be paid for. Results are shared
 * between visits, so never change them in place.
 */
export function onceEverywhere<T>(name: string, task: () => Promise<T>, { isPaid = true }: Options = {}): Promise<T> {
  const known = memory.get(name);
  if (known && known.until > Date.now()) return Promise.resolve(known.value as T);
  return once(name, async () => {
    const done = (value: unknown) => { remember(name, value); return value as T; };
    if (!hasStorage()) return done(await task());
    const key = `once:${hashed(name)}`;
    let isMine = false;
    try {
      const copy = await readCopy(name);
      if (copy) return done(copy.value);
      const giveUp = Date.now() + WAIT_MS;
      for (let wait = 250; isPaid && Date.now() < giveUp; wait = Math.min(wait * 1.5, 2_000)) {
        isMine = (await quick("SET", key, "busy", "NX", "EX", CLAIM_SECONDS)) === "OK";
        if (isMine) break;
        const state = await quick("GET", key);
        if (typeof state === "string" && state.startsWith("done")) {
          const made = await readCopy(name);
          if (made) return done(made.value);
          await sleep(Math.min(SETTLE_MS, Number(state.slice(5)) + SETTLE_MS - Date.now()));
          break;
        }
        await sleep(wait);
      }
    } catch {
      // Without storage, paying twice beats showing nothing.
    }
    try {
      const result = await task();
      // The copy comes first: others look for it as soon as they see "done".
      await saveCopy(name, result);
      if (isMine) await quick("SET", key, `done ${Date.now()}`, "EX", KEEP_SECONDS).catch(() => {});
      return done(result);
    } catch (error) {
      if (isMine) await quick("DEL", key).catch(() => {});
      throw error;
    }
  });
}

/** What `onceEverywhere` already holds under this name, without ever starting its task. */
export async function savedCopy<T>(name: string): Promise<T | null> {
  const known = memory.get(name);
  if (known && known.until > Date.now()) return known.value as T;
  const copy = hasStorage() ? await readCopy(name).catch(() => null) : null;
  if (copy) remember(name, copy.value);
  return copy ? (copy.value as T) : null;
}

/** For tests. */
export const forgetSaved = () => memory.clear();
