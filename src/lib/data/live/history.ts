import { unstable_cache } from "next/cache";
import { sportsDay } from "../../results";
import type { LeagueId, PlayerGameLog } from "../../types";
import { leagueCode, obj, text } from "./props-api";
import { once } from "./once";
import { eventsOrThrow, propsKey, requestEvents } from "./sgo";
import { shortName } from "./teams";
import { loadUsage } from "./usage";

/**
 * A player's recent games. Each lookup uses up to MAX_GAMES of the monthly
 * allowance, so it only runs when someone asks for one player, and is then
 * kept for two days for every statistic.
 */
const MAX_GAMES = 12;
/** Long enough for about 10 games, since the vendor may list oldest first. */
const DAYS_BACK: Record<LeagueId, number> = { nfl: 84, nba: 24, mlb: 13, nhl: 24, ncaaf: 84, ncaab: 38 };
const TWO_DAYS = 2 * 86_400;

export interface PlayerGame {
  date: string;
  opponent: string;
  isHome: boolean;
  /** By the vendor's statistic id. */
  stats: Record<string, number>;
}

export function mapHistory(league: LeagueId, playerId: string, data: unknown[]): PlayerGame[] {
  return data.flatMap((raw): PlayerGame[] => {
    const e = obj(raw);
    const status = obj(e.status);
    const date = text(status.startsAt);
    if (status.finalized !== true || status.cancelled === true || !date) return [];
    const [home, away] = [obj(obj(e.teams).home), obj(obj(e.teams).away)];
    const teamId = text(obj(obj(e.players)[playerId]).teamID);
    if (!teamId || (teamId !== home.teamID && teamId !== away.teamID)) return [];
    const isHome = teamId === home.teamID;
    const names = obj((isHome ? away : home).names);
    const opponent = text(names.long) ?? text(names.medium);
    if (!opponent) return [];

    const stats: Record<string, number> = {};
    for (const [stat, value] of Object.entries(obj(obj(obj(e.results).game)[playerId]))) if (typeof value === "number") stats[stat] = value;
    for (const value of Object.values(obj(e.odds))) {
      const o = obj(value);
      const stat = text(o.statID);
      if (stat && o.playerID === playerId && o.periodID === "game" && o.betTypeID === "ou" && typeof o.score === "number") stats[stat] = o.score;
    }
    // All zeros usually means the player sat out, which isn't a game to learn from.
    if (!Object.values(stats).some((v) => v !== 0)) return [];
    return [{ date, opponent: shortName(league, opponent), isHome, stats }];
  }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
}

/** One statistic, most recent game first. Combined ones such as "points+assists" can be added up. */
export function toLog(games: PlayerGame[], stat: string): PlayerGameLog[] {
  return games.flatMap(({ stats, ...game }) => {
    const parts = stat.split("+").map((s) => stats[s]);
    const value = stats[stat] ?? (parts.length > 1 && parts.every((p) => p !== undefined) ? parts.reduce((a, b) => a + b, 0) : undefined);
    // Night games start after midnight UTC, so use the US day they were played on.
    return value === undefined ? [] : [{ ...game, date: sportsDay(game.date), value }];
  });
}

/** What the daily props and results use on a busy day across all leagues. */
const GAMES_PER_DAY = 58;

/** Whether a lookup would leave enough of the month's games for every visitor's props and results. */
export function canSpareLookup(left: number, now: Date): boolean {
  const daysLeft = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate() - now.getUTCDate() + 1;
  return left - MAX_GAMES >= daysLeft * GAMES_PER_DAY;
}

export const PAUSED = "Recent games are paused to save this month's data for prices and results. Try again tomorrow.";

async function download(league: LeagueId, playerId: string): Promise<PlayerGame[]> {
  const now = Date.now();
  const usage = (await loadUsage())[1];
  // Only a plan with a known limit needs saving. If usage can't be read, don't risk it.
  if (usage.used === null || (usage.limit !== null && !canSpareLookup(usage.limit - usage.used, new Date(now)))) throw new Error(PAUSED);
  const query = {
    leagueID: leagueCode(league), playerID: playerId, finalized: "true",
    startsAfter: new Date(now - DAYS_BACK[league] * 86_400_000).toISOString(), startsBefore: new Date(now).toISOString(), limit: String(MAX_GAMES),
  };
  return mapHistory(league, playerId, eventsOrThrow(league, await requestEvents(league, propsKey(), query)));
}

const cached = unstable_cache((league: LeagueId, playerId: string, window: number) => { void window; return download(league, playerId); }, ["player-history-v1"], { revalidate: TWO_DAYS });

export const loadHistory = (league: LeagueId, playerId: string) =>
  once(`history ${league} ${playerId}`, () => cached(league, playerId, Math.floor(Date.now() / 1000 / TWO_DAYS)));
