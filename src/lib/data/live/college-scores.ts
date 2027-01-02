import { dayStart, sportsDay, type GameResult } from "../../results";
import { onceEverywhere, savedCopy } from "./once";
import { SPORT_KEYS } from "./odds-api";
import { obj, text } from "./props-api";
import { restAfterFailure } from "./rest";
import { loadUsage } from "./usage";

/**
 * College basketball's final scores from The Odds API. One request returns
 * every game of the last three days for 2 credits, where the props service
 * would count each of 100+ games a day. There are no player statistics.
 */
const COST = 2;
const DAY = 86_400_000;
const HOUR = 3_600_000;

/** What a day of price checks costs at most: 3 credits for each league playing, and room for fights. */
function creditsOn(day: Date): number {
  const date = day.toISOString().slice(5, 10);
  const between = (from: string, to: string) => (from <= to ? date >= from && date <= to : date >= from || date <= to);
  // The NBA, the NHL and college basketball run all through the college season.
  return 9.5 + 3 * [between("09-01", "02-15"), between("08-20", "01-21"), between("03-18", "11-06")].filter(Boolean).length;
}

/** Whether the scores would leave enough credits for every price check until the month ends. */
export function canAffordScores(left: number, now: Date): boolean {
  let needed = 0;
  for (let day = new Date(now); day.getUTCMonth() === now.getUTCMonth(); day = new Date(day.getTime() + DAY)) needed += creditsOn(day);
  return left - COST >= needed;
}

export function mapScores(data: unknown): GameResult[] {
  return (Array.isArray(data) ? data : []).flatMap((raw): GameResult[] => {
    const e = obj(raw);
    const [home, away, startsAt] = [text(e.home_team), text(e.away_team), text(e.commence_time)];
    if (e.completed !== true || !home || !away || !startsAt || Number.isNaN(Date.parse(startsAt)) || !Array.isArray(e.scores)) return [];
    const scoreOf = (team: string) => {
      const said = (e.scores as unknown[]).map(obj).filter((s) => s.name === team).map((s) => text(s.score) ?? "");
      return said.length === 1 && /^\d{1,3}$/.test(said[0]) ? Number(said[0]) : null;
    };
    const [homeScore, awayScore] = [scoreOf(home), scoreOf(away)];
    return homeScore === null || awayScore === null || homeScore === awayScore ? [] : [{ startsAt, home, away, homeScore, awayScore, players: {} }];
  });
}

async function download(): Promise<GameResult[]> {
  const key = process.env.ODDS_API_KEY;
  const { used, limit } = (await loadUsage())[0];
  if (!key || used === null || limit === null || !canAffordScores(limit - used, new Date())) throw new Error("College basketball scores are paused to save this month's credits");
  let response: Response;
  try {
    response = await fetch(`https://api.the-odds-api.com/v4/sports/${SPORT_KEYS.ncaab}/scores?${new URLSearchParams({ apiKey: key, daysFrom: "3", dateFormat: "iso" })}`, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
  } catch {
    throw new Error("College basketball scores couldn't be reached"); // the original error can hold the key
  }
  if (!response.ok) throw new Error(`College basketball scores answered ${response.status}`);
  return mapScores(await response.json());
}

/** Paid for at most once a day, and only when someone has an open bet on an earlier day's game. */
export async function collegeScores(day: string, now = Date.now()): Promise<GameResult[]> {
  const from = dayStart(day);
  const name = (asOf: string) => `scores ncaab ${asOf}`;
  // Three days of scores hold the whole of this day when asked for on either of the next two.
  const covering = [1, 2].map((n) => sportsDay(from + n * DAY));
  // A day is over at 11:00 UTC, an hour after the next begins.
  const today = sportsDay(now - HOUR);
  const ofDay = (games: GameResult[]) => games.filter((g) => sportsDay(g.startsAt) === day);
  for (const asOf of covering) {
    const saved = await savedCopy<GameResult[]>(name(asOf));
    if (saved) return ofDay(saved);
  }
  // Too old to ask for. An error here would stop a bet placed days ahead from ever reaching its game's day.
  if (!covering.includes(today)) return [];
  return ofDay(await restAfterFailure(name(today), () => onceEverywhere(name(today), download)));
}
