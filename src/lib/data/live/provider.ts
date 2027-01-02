import { HOURS_AFTER_START } from "../../closing";
import { parseLeague } from "../../leagues";
import type { MarketKey } from "../../market";
import { dayStart, sportsDay } from "../../results";
import { LEAGUE_IDS, type GameDetail, type LeagueId } from "../../types";
import type { SportsDataProvider } from "../provider";
import { loadHistory, toLog } from "./history";
import { loadInjuries } from "./injuries";
import { loadProps, toLines, toMarkets } from "./props";
import { onceEverywhere } from "./once";
import { checkDay, isCheckDay, priceWindow } from "./schedule";
import { restAfterFailure } from "./rest";
import { loadResults } from "./scores";
import { loadUsage } from "./usage";
import { withPrevious } from "./previous";
import { mapOdds, mapSchedule, markPossible, SPORT_KEYS, unpricedGames, type OddsSnapshot, type Scheduled } from "./odds-api";

/**
 * Real games and odds from The Odds API.
 *
 * Credit budget: one league refresh costs 3 credits (3 markets x 1 region), and
 * leagues with no games cost nothing. Each league is fetched at most once per
 * sports day, on the first visit after its check is due, and less often when
 * `isCheckDay` says so. Schedules, which decide when that is, don't use credits.
 * The busiest months cost about 480 of the free plan's 500, counting fights
 * (1 credit, 3 days a week); a test adds up a whole year.
 * What's left over pays for closing prices on recorded picks (see `canSpare`).
 */
const DAY_SECONDS = 86_400;
/** Checks can be a week apart, and an early expiry would cost an extra one. */
const KEEP_SECONDS = 9 * DAY_SECONDS;

function apiKey(): string {
  const key = process.env.ODDS_API_KEY;
  if (!key) throw new Error("ODDS_API_KEY is not set");
  return key;
}

/**
 * A league's upcoming games, which are free to look up. The "day" copy stays
 * the same all day, because it decides when prices are paid for. Books add games
 * through the day, so the "hour" copy decides which games are shown.
 */
async function loadSchedule(league: LeagueId, now: Date, every: "day" | "hour" = "day"): Promise<Scheduled[]> {
  const key = apiKey();
  const stamp = every === "day" ? sportsDay(now.getTime()) : now.toISOString().slice(0, 13);
  try {
    return await restAfterFailure(`schedule ${league} ${every}`, () => onceEverywhere(`schedule ${every} ${league} ${stamp}`, async () => {
      const response = await fetch(`https://api.the-odds-api.com/v4/sports/${SPORT_KEYS[league]}/events?${new URLSearchParams({ apiKey: key, dateFormat: "iso" })}`, {
        headers: { [`x-schedule-${every}`]: stamp },
        cache: "force-cache",
        next: { revalidate: every === "day" ? KEEP_SECONDS : 7_200 },
        signal: AbortSignal.timeout(5_000),
      });
      return mapSchedule(response.ok ? await response.json() : null);
    }, { isPaid: false }));
  } catch {
    // Falls through: without a schedule, prices are checked at the usual morning time.
  }
  console.error(`The Odds API schedule for ${league} is unavailable`);
  return [];
}

const starts = (schedule: Scheduled[]) => schedule.map((s) => s.startsAt);

/** Past days are judged by the schedule saved that day, since finished games drop off today's. */
const isDue = (league: LeagueId, now: Date) => async (day: string) =>
  isCheckDay(league, day, league === "mma" ? [] : starts(await loadSchedule(league, day < sportsDay(now.getTime()) ? new Date(dayStart(day)) : now)));
const windowFor = (league: LeagueId, now: Date, schedule: Scheduled[]) => priceWindow(now.getTime(), starts(schedule), isDue(league, now));
const withLastCheck = (league: LeagueId, day: string, games: GameDetail[]) =>
  withPrevious(league, day, () => checkDay(sportsDay(dayStart(day) - DAY_SECONDS * 1_000), -1, isDue(league, new Date())), games);

interface Loaded extends OddsSnapshot {
  league: LeagueId;
  day: string;
  /** Today's and tomorrow's games that have no price yet. */
  unpriced: GameDetail[];
  /** Why there are no prices, when they couldn't be loaded. */
  error?: unknown;
}

async function load(league: LeagueId, now: Date, hoursAfterStart = 0): Promise<Loaded> {
  const [daily, hourly] = await Promise.all([loadSchedule(league, now), loadSchedule(league, now, "hour")]);
  const { day, next } = await windowFor(league, now, daily);
  const schedule = hourly.length ? hourly : daily;
  let error: unknown;
  const { games: found, updatedAt } = await restAfterFailure(`odds ${league}`, () => requestOdds(league, league === "mma" ? "h2h" : "h2h,spreads,totals", { "x-refresh-window": day }, now, hoursAfterStart)).catch((e: unknown): OddsSnapshot => {
    // The games themselves are still worth showing.
    if (!schedule.length) throw e;
    error = e;
    return { games: [], updatedAt: null };
  });
  const unpriced = unpricedGames(league, schedule, found, now.getTime(), dayStart(sportsDay(now.getTime())) + 2 * DAY_SECONDS * 1_000, next);
  const all = league === "mma" ? [...found, ...unpriced] : markPossible([...found, ...unpriced]);
  const games = all.slice(0, found.length);
  return { league, day, error, unpriced: all.slice(found.length), games: updatedAt ? games.map((g) => ({ ...g, pricesAt: updatedAt })) : games, updatedAt };
}

const MARKET_CODES: Record<MarketKey, string> = { moneyline: "h2h", spread: "spreads", total: "totals" };
/** Five leagues at 3 credits each, and room for fights. */
const CREDITS_PER_DAY = 15.5;

/** Whether credits would be left over after every daily check until the month ends. */
export function canSpare(left: number, cost: number, now: Date): boolean {
  const daysLeft = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate() - now.getUTCDate() + 1;
  return left - cost >= daysLeft * CREDITS_PER_DAY;
}

/** Costs 1 credit per market, at most once per league and hour. */
async function loadClosing(league: LeagueId, markets: MarketKey[]): Promise<GameDetail[] | null> {
  const now = new Date();
  const odds = (await loadUsage())[0];
  if (odds.used === null || odds.limit === null || !canSpare(odds.limit - odds.used, markets.length, now)) return null;
  const codes = markets.map((m) => MARKET_CODES[m]).sort().join(",");
  return (await requestOdds(league, codes, { "x-closing-hour": now.toISOString().slice(0, 13) }, now)).games;
}

/** `headers` are part of the cache key: a new value means a new paid request instead of old odds. */
async function requestOdds(league: LeagueId, markets: string, headers: Record<string, string>, now: Date, hoursAfterStart = 0): Promise<OddsSnapshot> {
  const body = await onceEverywhere(`odds ${league} ${markets} ${JSON.stringify(headers)}`, () => downloadOdds(league, markets, headers));
  return mapOdds(league, body, now, hoursAfterStart);
}

async function downloadOdds(league: LeagueId, markets: string, headers: Record<string, string>): Promise<unknown> {
  const query = new URLSearchParams({ apiKey: apiKey(), regions: "us", markets, oddsFormat: "american", dateFormat: "iso" });
  let response: Response;
  try {
    response = await fetch(`https://api.the-odds-api.com/v4/sports/${SPORT_KEYS[league]}/odds?${query}`, {
      headers,
      cache: "force-cache",
      next: { revalidate: KEEP_SECONDS },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (cause) {
    // Never log the request itself: its address contains the key.
    throw new Error(`The Odds API could not be reached for ${league} (${cause instanceof Error ? cause.name : "unknown"})`);
  }
  if (!response.ok) throw new Error(`The Odds API answered ${response.status} for ${league}`);
  return response.json();
}

async function loadMany(leagues: readonly LeagueId[]) {
  const now = new Date();
  const results = await Promise.allSettled(leagues.map((l) => load(l, now)));
  const errorOf = (r: PromiseSettledResult<Loaded>): unknown => (r.status === "rejected" ? r.reason : r.value.error);
  const failed = leagues.filter((_, i) => errorOf(results[i]));
  const errors = results.map(errorOf).filter(Boolean);
  for (const e of errors) console.error(e instanceof Error ? e.message : "Odds request failed");
  // One broken league shouldn't hide the rest, but total failure must not look like "no games".
  if (results.every((r) => r.status === "rejected")) throw errors[0];
  return { snapshots: results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])), failed };
}

async function propsAndGames(league: LeagueId) {
  const [snapshot, odds] = await Promise.all([
    loadProps(league),
    // Only used to link props to game pages, so props still work without it.
    loadMany([league]).catch(() => null),
  ]);
  return { snapshot, games: odds?.snapshots.flatMap((s) => [...s.games, ...s.unpriced]).map((g) => g.game) ?? [] };
}

async function propsFor(league: LeagueId) {
  const { snapshot, games } = await propsAndGames(league);
  return toMarkets(league, snapshot, games, new Date());
}

const byStart = (x: GameDetail, y: GameDetail) => x.game.startsAt.localeCompare(y.game.startsAt);

export const liveProvider: SportsDataProvider = {
  info: {
    name: "The Odds API and SportsGameOdds",
    isSimulated: false,
    get hasProps() {
      return Boolean(process.env.SPORTSGAMEODDS_API_KEY);
    },
  },
  async listGames(league) {
    const { snapshots } = await loadMany(league ? [league] : LEAGUE_IDS);
    return (await Promise.all(snapshots.map(async (s) => [...await withLastCheck(s.league, s.day, s.games), ...s.unpriced]))).flat().sort(byStart);
  },
  async getGame(id) {
    // Ids look like "nfl_abc123", so one game needs only one league's data.
    const league = parseLeague(id.split("_")[0]);
    if (!league) return null;
    const { snapshots: [{ day, games, unpriced }] } = await loadMany([league]);
    return [...await withLastCheck(league, day, games), ...unpriced].find((g) => g.game.id === id) ?? null;
  },
  async listProps({ league, gameId } = {}) {
    if (!this.info.hasProps) return [];
    const wanted = league ?? parseLeague(gameId?.split("_")[0]);
    const props = (await Promise.all((wanted ? [wanted] : LEAGUE_IDS).map(propsFor))).flat();
    return gameId ? props.filter((p) => p.game.id === gameId) : props;
  },
  async getProp(id) {
    const league = parseLeague(id.split("~")[0]);
    if (!league || !this.info.hasProps) return null;
    return (await propsFor(league)).find((p) => p.id === id) ?? null;
  },
  async playerLog(id) {
    const league = parseLeague(id.split("~")[0]);
    // Only players with a current prop, so made-up ids can't spend the allowance.
    if (!league || !(await this.getProp(id))) return [];
    const [, , playerId, stat] = id.split("~");
    return toLog(await loadHistory(league, playerId), stat.replaceAll(".", "+"));
  },
  async nextPriceCheck(league) {
    const now = new Date();
    return new Date((await windowFor(league, now, await loadSchedule(league, now))).next).toISOString();
  },
  async pregamePrices(league) {
    const { games, error } = await load(league, new Date(), HOURS_AFTER_START);
    if (error) throw error;
    return games;
  },
  closingPrices: loadClosing,
  usage: () => loadUsage(),
  results: loadResults,
  async gameLines(league) {
    if (!this.info.hasProps) return new Map();
    const { snapshot, games } = await propsAndGames(league);
    return toLines(snapshot, games);
  },
  injuries: (game) => loadInjuries(game),
  propsUpdatedAt: async (league) => (await loadProps(league)).fetchedAt,
  async status() {
    const { snapshots, failed } = await loadMany(LEAGUE_IDS);
    const times = snapshots.flatMap((s) => (s.updatedAt ? [s.updatedAt] : [])).sort();
    return { updatedAt: times.at(-1) ?? null, failed };
  },
};
