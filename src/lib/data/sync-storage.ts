import { createHash } from "node:crypto";
import { command, hasStorage } from "./redis";

/** Locked copies of people's bets. */
export const isSyncAvailable = hasStorage;

/** Synced bets, and proven records, which use the same safe way of writing. */
type Space = "sync" | "record";

/** Unused copies are dropped after this long; every sync restarts the clock. */
const KEEP_SECONDS = 400 * 86_400;
const REQUESTS_PER_MINUTE = 40;

export interface StoredCopy {
  version: number;
  data: string | null;
}

export async function readCopy(id: string, space: Space = "sync"): Promise<StoredCopy> {
  const raw = await command("GETEX", `${space}:${id}`, "EX", KEEP_SECONDS);
  return typeof raw === "string" ? (JSON.parse(raw) as StoredCopy) : { version: 0, data: null };
}

/** Writes only when nobody else has since `version` was read. */
const SWAP = `local c = redis.call('GET', KEYS[1])
local v = 0
if c then v = cjson.decode(c).version end
if v ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1`;

export async function writeCopy(id: string, version: number, data: string, space: Space = "sync"): Promise<boolean> {
  const next: StoredCopy = { version: version + 1, data };
  return (await command("EVAL", SWAP, 1, `${space}:${id}`, version, JSON.stringify(next), KEEP_SECONDS)) === 1;
}

export const removeCopy = (id: string, space: Space = "sync") => command("DEL", `${space}:${id}`);

const scramble = (address: string) => createHash("sha256").update(`linescope:${address}`).digest("hex").slice(0, 24);

/** New copies and records per address and day. Phones on one network can share an address, so this is generous. */
const NEW_PER_DAY = 40;

/** Stops one person filling the shared storage. Forgotten after a day. */
export async function isTooManyNew(address: string): Promise<boolean> {
  const key = `new:${scramble(address)}:${Math.floor(Date.now() / 86_400_000)}`;
  const count = await command("INCR", key);
  if (count === 1) await command("EXPIRE", key, 86_400);
  return Number(count) > NEW_PER_DAY;
}

/** Slows down abuse. Addresses are hashed and forgotten within two minutes. */
export async function isTooFast(address: string): Promise<boolean> {
  const who = scramble(address);
  const key = `rate:${who}:${Math.floor(Date.now() / 60_000)}`;
  const count = await command("INCR", key);
  if (count === 1) await command("EXPIRE", key, 120);
  return Number(count) > REQUESTS_PER_MINUTE;
}
