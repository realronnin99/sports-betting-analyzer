import { createHash } from "node:crypto";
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

/** Downloads known to be in the shared cache, so storage is asked about each only once per server. */
const saved = new Set<string>();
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

/**
 * Like `once`, but across every server the host is running. The first to ask
 * claims the download and the others wait, then read the result from the shared
 * cache. `name` must change whenever new data should be paid for.
 */
export function onceEverywhere<T>(name: string, task: () => Promise<T>): Promise<T> {
  return once(name, async () => {
    if (!hasStorage() || saved.has(name)) return task();
    const key = `once:${createHash("sha256").update(name).digest("hex").slice(0, 32)}`;
    let isMine = false;
    try {
      const giveUp = Date.now() + WAIT_MS;
      for (let wait = 250; Date.now() < giveUp; wait = Math.min(wait * 1.5, 2_000)) {
        isMine = (await quick("SET", key, "busy", "NX", "EX", CLAIM_SECONDS)) === "OK";
        if (isMine) break;
        const state = await quick("GET", key);
        if (typeof state === "string" && state.startsWith("done")) {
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
      if (saved.size > 1_000) saved.clear();
      saved.add(name);
      if (isMine) await quick("SET", key, `done ${Date.now()}`, "EX", KEEP_SECONDS).catch(() => {});
      return result;
    } catch (error) {
      if (isMine) await quick("DEL", key).catch(() => {});
      throw error;
    }
  });
}

/** For tests. */
export const forgetSaved = () => saved.clear();
