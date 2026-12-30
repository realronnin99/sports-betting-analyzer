import { createHash } from "node:crypto";

/** Locked copies of people's bets, kept in Upstash Redis through its web API. */
const url = () => process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
export const isSyncAvailable = () => Boolean(url() && token());

/** Unused copies are dropped after this long; every sync restarts the clock. */
const KEEP_SECONDS = 400 * 86_400;
const REQUESTS_PER_MINUTE = 40;

async function command(...args: (string | number)[]): Promise<unknown> {
  const response = await fetch(url()!, {
    method: "POST", headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(args), cache: "no-store", signal: AbortSignal.timeout(8_000),
  });
  const body = (await response.json().catch(() => null)) as { result?: unknown } | null;
  if (!response.ok || !body || !("result" in body)) throw new Error(`Sync storage answered ${response.status}`);
  return body.result;
}

export interface StoredCopy {
  version: number;
  data: string | null;
}

export async function readCopy(id: string): Promise<StoredCopy> {
  const raw = await command("GETEX", `sync:${id}`, "EX", KEEP_SECONDS);
  return typeof raw === "string" ? (JSON.parse(raw) as StoredCopy) : { version: 0, data: null };
}

/** Writes only when nobody else has since `version` was read. */
const SWAP = `local c = redis.call('GET', KEYS[1])
local v = 0
if c then v = cjson.decode(c).version end
if v ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1`;

export async function writeCopy(id: string, version: number, data: string): Promise<boolean> {
  const next: StoredCopy = { version: version + 1, data };
  return (await command("EVAL", SWAP, 1, `sync:${id}`, version, JSON.stringify(next), KEEP_SECONDS)) === 1;
}

export const removeCopy = (id: string) => command("DEL", `sync:${id}`);

/** Slows down abuse. Addresses are hashed and forgotten within two minutes. */
export async function isTooFast(address: string): Promise<boolean> {
  const who = createHash("sha256").update(`linescope:${address}`).digest("hex").slice(0, 24);
  const key = `rate:${who}:${Math.floor(Date.now() / 60_000)}`;
  const count = await command("INCR", key);
  if (count === 1) await command("EXPIRE", key, 120);
  return Number(count) > REQUESTS_PER_MINUTE;
}
