import { isBet } from "../bets";
import { settleBets } from "../results";
import type { MarketKey } from "../market";
import { judgeClose, needsClose, recordPicks, scanValue, VALUE_LEAGUES, type RecordedPick } from "../value";
import { getProvider } from "./index";
import { once } from "./live/once";
import type { SportsDataProvider } from "./provider";
import { command, hasStorage } from "./redis";

/** One entry per pick, shared by everyone. Entries are added and graded here, never taken from a browser. */
const KEY = "picks:v1";

export function canKeepRecord({ info, results }: SportsDataProvider = getProvider()): boolean {
  return hasStorage() && !info.isSimulated && Boolean(results) && info.hasProps;
}

async function readPicks(): Promise<RecordedPick[]> {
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

/** Compares picks that are about to start with fresh prices. Returns the ones it could judge. */
async function closePicks(provider: SportsDataProvider, picks: RecordedPick[]): Promise<RecordedPick[]> {
  const leagues = [...new Set(picks.map((p) => p.league))];
  return (await Promise.all(leagues.map(async (league) => {
    const mine = picks.filter((p) => p.league === league);
    const markets = [...new Set(mine.map((p) => p.market.toLowerCase() as MarketKey))];
    const games = await provider.closingPrices?.(league, markets).catch(() => null);
    return mine.flatMap((pick) => {
      const detail = games?.find((g) => g.game.id === pick.id);
      const close = detail && judgeClose(pick, detail);
      return close ? [{ ...pick, close }] : [];
    });
  }))).flat();
}

/** Saves today's picks, checks prices before their games, grades finished ones, and returns the whole record. */
export async function updateRecord(provider: SportsDataProvider, now: number): Promise<RecordedPick[]> {
  const [saved, today] = await Promise.all([
    readPicks(),
    // One league at a time, so a broken one doesn't stop the rest. Prices come from the daily check, at no extra cost.
    Promise.all(VALUE_LEAGUES.map((league) => provider.listGames(league).catch(() => []))),
  ]);
  const record = recordPicks(saved, scanValue(today.flat(), now).picks, now);
  // HSETNX keeps the first price when two visits save the same pick at once.
  await Promise.all(record.slice(0, record.length - saved.length).map((b) => command("HSETNX", KEY, b.id, JSON.stringify(b))));
  const closed = await closePicks(provider, record.filter((b) => needsClose(b, now)));
  const graded = await settleBets(record, now, (league, day) => provider.results!(league, day).catch(() => null));
  const changed: RecordedPick[] = [...closed, ...graded];
  if (changed.length) await command("HSET", KEY, ...changed.flatMap((b) => [b.id, JSON.stringify(b)]));
  const byId = new Map(changed.map((b) => [b.id, b]));
  return record.map((b) => byId.get(b.id) ?? b);
}

/** Shared by visitors for a minute, so a busy day doesn't use up the database plan. */
const FRESH_MS = 60_000;
let recent: { at: number; record: RecordedPick[] } | null = null;

/** Null when there's no record to show. Needs a real visit, so call `connection()` first. */
export async function loadRecord(): Promise<RecordedPick[] | null> {
  const provider = getProvider();
  if (!canKeepRecord(provider)) return null;
  if (recent && Date.now() - recent.at < FRESH_MS) return recent.record;
  try {
    const record = await once("pick record", () => updateRecord(provider, Date.now()));
    recent = { at: Date.now(), record };
    return record;
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Pick record failed");
    return null;
  }
}
