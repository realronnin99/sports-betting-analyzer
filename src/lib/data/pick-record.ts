import { isBet } from "../bets";
import { settleBets } from "../results";
import type { Bet } from "../types";
import { recordPicks, scanValue, VALUE_LEAGUES } from "../value";
import { getProvider } from "./index";
import type { SportsDataProvider } from "./provider";
import { command, hasStorage } from "./redis";

/** One entry per pick, shared by everyone. Entries are added and graded here, never taken from a browser. */
const KEY = "picks:v1";

export function canKeepRecord({ info, results }: SportsDataProvider = getProvider()): boolean {
  return hasStorage() && !info.isSimulated && Boolean(results) && info.hasProps;
}

async function readPicks(): Promise<Bet[]> {
  const raw = await command("HGETALL", KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter((_, i) => i % 2 === 1).flatMap((text) => {
    try {
      const bet: unknown = JSON.parse(String(text));
      return isBet(bet) ? [bet] : [];
    } catch {
      return [];
    }
  });
}

/** Saves today's picks, grades finished ones, and returns the whole record. */
export async function updateRecord(provider: SportsDataProvider, now: number): Promise<Bet[]> {
  const [saved, today] = await Promise.all([
    readPicks(),
    // One league at a time, so a broken one doesn't stop the rest. Prices come from the daily check, at no extra cost.
    Promise.all(VALUE_LEAGUES.map((league) => provider.listGames(league).catch(() => []))),
  ]);
  const record = recordPicks(saved, scanValue(today.flat(), now).picks, now);
  // HSETNX keeps the first price when two visits save the same pick at once.
  await Promise.all(record.slice(0, record.length - saved.length).map((b) => command("HSETNX", KEY, b.id, JSON.stringify(b))));
  const graded = await settleBets(record, now, (league, day) => provider.results!(league, day).catch(() => null));
  if (graded.length) await command("HSET", KEY, ...graded.flatMap((b) => [b.id, JSON.stringify(b)]));
  const byId = new Map(graded.map((b) => [b.id, b]));
  return record.map((b) => byId.get(b.id) ?? b);
}

/** Null when there's no record to show. Needs a real visit, so call `connection()` first. */
export async function loadRecord(): Promise<Bet[] | null> {
  const provider = getProvider();
  if (!canKeepRecord(provider)) return null;
  try {
    return await updateRecord(provider, Date.now());
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Pick record failed");
    return null;
  }
}
