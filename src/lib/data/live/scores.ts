import { dayStart, isDayOver, MAX_DAYS_BACK, RESULT_LEAGUES, sportsDay, type GameResult } from "../../results";
import type { LeagueId } from "../../types";
import { hasSpareGames } from "./budget";
import { collegeScores } from "./college-scores";
import { onceEverywhere } from "./once";
import { leagueCode, nameFromId, obj, statLabel, text, type Json } from "./props-api";
import { eventsOrThrow, propsKey, requestEvents } from "./sgo";
import { sharedCopy } from "./shared-copy";

/** Final scores and player statistics. The vendor advises grading from each market's own `score`. */
export function mapResults(data: unknown[]): GameResult[] {
  return data.flatMap((raw): GameResult[] => {
    const e = obj(raw);
    const status = obj(e.status);
    const [home, away] = [obj(obj(e.teams).home), obj(obj(e.teams).away)];
    const name = (t: Json) => text(obj(t.names).long) ?? text(obj(t.names).medium);
    const [homeName, awayName, startsAt] = [name(home), name(away), text(status.startsAt)];
    if (status.finalized !== true || status.cancelled === true || !homeName || !awayName || !startsAt) return [];
    if (typeof home.score !== "number" || typeof away.score !== "number") return [];
    const players: GameResult["players"] = {};
    for (const value of Object.values(obj(e.odds))) {
      const o = obj(value);
      const [id, stat] = [text(o.playerID), text(o.statID)];
      if (!id || !stat || o.betTypeID !== "ou" || o.periodID !== "game" || o.cancelled === true || typeof o.score !== "number") continue;
      const player = text(obj(obj(e.players)[id]).name) ?? nameFromId(id);
      (players[player] ??= {})[statLabel(stat)] = o.score;
    }
    return [{ startsAt, home: homeName, away: awayName, homeScore: home.score, awayScore: away.score, players }];
  });
}

/** Recent days always load. Older ones wait when the month's allowance is running short. */
const RECENT_DAYS = 3;

async function download(league: LeagueId, day: string): Promise<GameResult[]> {
  const start = dayStart(day);
  const limit = league === "ncaaf" ? 100 : 25;
  if (day < sportsDay(Date.now() - RECENT_DAYS * 86_400_000) && !(await hasSpareGames(limit))) throw new Error(`Older ${league} results are paused to save this month's data`);
  const query = {
    leagueID: leagueCode(league),
    finalized: "true",
    startsAfter: new Date(start).toISOString(),
    startsBefore: new Date(start + 86_400_000).toISOString(),
  };
  return mapResults(eventsOrThrow(league, await requestEvents(league, propsKey(), { ...query, limit: String(limit) })));
}

/** A finished day never changes, so it's paid for once. `attempt` lets an empty day be tried again. */
const cached = sharedCopy("results-v1", 30 * 86_400, (league: LeagueId, day: string, attempt: string) => { void attempt; return download(league, day); });

export async function loadResults(league: LeagueId, day: string): Promise<GameResult[]> {
  const now = Date.now();
  // Bounds what a stranger's requests could use of the monthly allowance.
  const allowed = RESULT_LEAGUES.includes(league) && /^\d{4}-\d{2}-\d{2}$/.test(day) && isDayOver(day, now) && day >= sportsDay(now - MAX_DAYS_BACK * 86_400_000);
  if (!allowed) return [];
  if (league === "ncaab") return collegeScores(day, now);
  const load = (attempt: string) => onceEverywhere(`results ${league} ${day} ${attempt}`, () => cached(league, day, attempt));
  const games = await load("");
  return games.length ? games : load(`hour-${Math.floor(now / 3_600_000)}`);
}
