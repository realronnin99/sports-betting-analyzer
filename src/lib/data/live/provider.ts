import { parseLeague } from "../../leagues";
import { LEAGUE_IDS, type GameDetail, type LeagueId } from "../../types";
import type { SportsDataProvider } from "../provider";
import { loadHistory, toLog } from "./history";
import { loadProps, toMarkets } from "./props";
import { loadResults } from "./scores";
import { mapOdds, SPORT_KEYS, type OddsSnapshot } from "./odds-api";

/**
 * Real games and odds from The Odds API.
 *
 * Credit budget: one league refresh costs 3 credits (3 markets x 1 region), and
 * leagues with no games cost nothing. Each league is fetched at most once per
 * 24-hour window, on the first visit that needs it. All six leagues every day
 * for 31 days would be 558 credits, but they are never all in season for a
 * full month; five leagues cost 465 of the free plan's 500.
 */
const DAY_SECONDS = 86_400;
/** Windows start at 15:00 UTC, late morning in the eastern US. */
const WINDOW_OFFSET = 15 * 3600;

export const refreshWindow = (now: Date) => String(Math.floor((now.getTime() / 1000 - WINDOW_OFFSET) / DAY_SECONDS));

async function load(league: LeagueId, now: Date): Promise<OddsSnapshot> {
  const key = process.env.ODDS_API_KEY;
  if (!key) throw new Error("ODDS_API_KEY is not set");
  const query = new URLSearchParams({ apiKey: key, regions: "us", markets: "h2h,spreads,totals", oddsFormat: "american", dateFormat: "iso" });
  let response: Response;
  try {
    response = await fetch(`https://api.the-odds-api.com/v4/sports/${SPORT_KEYS[league]}/odds?${query}`, {
      // Part of the cache key: a new window means a new request instead of old odds.
      headers: { "x-refresh-window": refreshWindow(now) },
      cache: "force-cache",
      next: { revalidate: DAY_SECONDS },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (cause) {
    // Never log the request itself: its address contains the key.
    throw new Error(`The Odds API could not be reached for ${league} (${cause instanceof Error ? cause.name : "unknown"})`);
  }
  if (!response.ok) throw new Error(`The Odds API answered ${response.status} for ${league}`);
  return mapOdds(league, await response.json(), now);
}

async function loadMany(leagues: readonly LeagueId[]) {
  const now = new Date();
  const results = await Promise.allSettled(leagues.map((l) => load(l, now)));
  const failed = leagues.filter((_, i) => results[i].status === "rejected");
  const errors = results.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));
  for (const e of errors) console.error(e instanceof Error ? e.message : "Odds request failed");
  // One broken league shouldn't hide the rest, but total failure must not look like "no games".
  if (failed.length === leagues.length) throw errors[0];
  return { snapshots: results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])), failed };
}

async function propsFor(league: LeagueId) {
  const [snapshot, odds] = await Promise.all([
    loadProps(league),
    // Only used to link props to game pages, so props still work without it.
    loadMany([league]).catch(() => null),
  ]);
  return toMarkets(league, snapshot, odds?.snapshots[0].games.map((g) => g.game) ?? [], new Date());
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
    return snapshots.flatMap((s) => s.games).sort(byStart);
  },
  async getGame(id) {
    // Ids look like "nfl_abc123", so one game needs only one league's data.
    const league = parseLeague(id.split("_")[0]);
    if (!league) return null;
    const { snapshots } = await loadMany([league]);
    return snapshots[0].games.find((g) => g.game.id === id) ?? null;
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
  results: loadResults,
  propsUpdatedAt: async (league) => (await loadProps(league)).fetchedAt,
  async status() {
    const { snapshots, failed } = await loadMany(LEAGUE_IDS);
    const times = snapshots.flatMap((s) => (s.updatedAt ? [s.updatedAt] : [])).sort();
    return { updatedAt: times.at(-1) ?? null, failed };
  },
};
