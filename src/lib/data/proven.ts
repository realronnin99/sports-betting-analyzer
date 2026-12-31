import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { isBet } from "../bets";
import { lockPick, type LockRequest, type ProvenRecord } from "../proven";
import { settleBets } from "../results";
import type { Bet } from "../types";
import { checkPicks } from "./check";
import { getProvider } from "./index";
import { canKeepRecord } from "./pick-record";
import { readCopy, removeCopy, writeCopy } from "./sync-storage";

/** Needs real prices to check picks, final scores to grade them, and a database. */
export const canProve = () => canKeepRecord();

interface Stored extends ProvenRecord {
  /** Only a hash of the owner's key is kept. */
  owner: string;
}

const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const isOwner = (stored: Stored, key: string) => timingSafeEqual(Buffer.from(hash(key)), Buffer.from(stored.owner));

async function read(id: string): Promise<{ version: number; record: Stored } | null> {
  const { version, data } = await readCopy(id, "record");
  if (!data) return null;
  const record = JSON.parse(data) as Stored;
  return { version, record: { ...record, picks: record.picks.filter(isBet) } };
}
const write = (id: string, version: number, record: Stored) => writeCopy(id, version, JSON.stringify(record), "record");

export async function createProven(name: string, now: number): Promise<{ id: string; key: string }> {
  const [id, key] = [randomBytes(12).toString("hex"), randomBytes(24).toString("hex")];
  if (!(await write(id, 0, { name, createdAt: new Date(now).toISOString(), picks: [], owner: hash(key) }))) throw new Error("Record id was taken");
  return { id, key };
}

/** The record with finished games graded, or null when it doesn't exist. */
export async function loadProven(id: string, now: number): Promise<ProvenRecord | null> {
  const stored = await read(id);
  if (!stored) return null;
  const provider = getProvider();
  const graded = new Map((await settleBets(stored.record.picks, now, (league, day) => provider.results!(league, day).catch(() => null))).map((b) => [b.id, b]));
  const picks = stored.record.picks.map((b) => graded.get(b.id) ?? b);
  // If someone else wrote meanwhile, the next visit grades again.
  if (graded.size) await write(id, stored.version, { ...stored.record, picks });
  return { name: stored.record.name, createdAt: stored.record.createdAt, picks };
}

/** `lockedBy` is the owner's name, and set only when the pick is new. */
type Outcome = { pick: Bet; lockedBy?: string } | { error: string; status: number };
const GONE = { error: "This record no longer exists.", status: 404 };
const NOT_YOURS = { error: "This record belongs to someone else.", status: 403 };

export async function addProven(id: string, key: string, request: LockRequest, now: number): Promise<Outcome> {
  const first = await read(id);
  if (!first) return GONE;
  if (!isOwner(first.record, key)) return NOT_YOURS;
  const [price] = await checkPicks(getProvider(), [request.pick], now);
  let stored: typeof first | null = first;
  for (let attempt = 0; attempt < 4 && stored; attempt++) {
    const known = stored.record.picks.find((p) => p.id === request.id);
    if (known) return { pick: known };
    const pick = lockPick(stored.record, request, price, Date.now());
    if (typeof pick === "string") return { error: pick, status: 422 };
    if (await write(id, stored.version, { ...stored.record, picks: [pick, ...stored.record.picks] })) return { pick, lockedBy: stored.record.name };
    stored = await read(id);
  }
  return stored ? { error: "Couldn't lock it just now. Try again.", status: 409 } : GONE;
}

export async function removeProven(id: string, key: string): Promise<{ error: string; status: number } | null> {
  const stored = await read(id);
  if (!stored) return null;
  if (!isOwner(stored.record, key)) return NOT_YOURS;
  await removeCopy(id, "record");
  return null;
}
