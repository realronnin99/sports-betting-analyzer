import { dayStart, sportsDay } from "../../results";
import type { LeagueId } from "../../types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Late enough that most books have posted, early enough to act on. */
const HOURS_BEFORE = 4;
/** 14:00 and 15:00 UTC: morning in the eastern US. */
const EARLIEST = 4 * HOUR;
const NO_GAMES = 5 * HOUR;

/** When to check a league's prices on one sports day: ahead of its typical start, and before a busy day's first wave, but not for a lone early game. */
export function checkTime(day: string, starts: readonly string[]): number {
  const open = dayStart(day);
  const today = starts.map((s) => Date.parse(s)).filter((t) => t >= open && t < open + DAY).sort((x, y) => x - y);
  if (!today.length) return open + NO_GAMES;
  const typical = today[Math.floor((today.length - 1) / 2)] - HOURS_BEFORE * HOUR;
  const firstWave = today[Math.min(today.length - 1, Math.max(1, Math.floor(today.length / 5)))] - HOUR;
  return Math.max(open + EARLIEST, Math.min(typical, firstWave));
}

const [WEDNESDAY, FRIDAY, SATURDAY] = [3, 5, 6];
/** Prices are checked daily while a league has a game this many days ahead. */
const DAYS_AHEAD = 5;

/**
 * Whether a league's prices are paid for on this day. Fights are listed all
 * year, and next season's games months ahead, so daily checks would use up the
 * free plan. In October six leagues overlap, so the WNBA is only checked on
 * days with a game. `starts` is the schedule as it was on that day; an unknown
 * one counts as a normal day.
 */
export function isCheckDay(league: LeagueId, day: string, starts: readonly string[]): boolean {
  const open = dayStart(day);
  const weekday = new Date(open).getUTCDay();
  if (league === "mma") return [WEDNESDAY, FRIDAY, SATURDAY].includes(weekday);
  const until = open + (league === "wnba" ? 1 : DAYS_AHEAD) * DAY;
  return !starts.length || weekday === WEDNESDAY || starts.some((s) => Date.parse(s) >= open && Date.parse(s) < until);
}

type IsDue = (day: string) => boolean | Promise<boolean>;
const daysFrom = (day: string, days: number) => sportsDay(dayStart(day) + days * DAY);

/** The nearest day with a check, going back (-1) or forward (1) from `day` itself. */
export async function checkDay(day: string, step: 1 | -1, isDue: IsDue): Promise<string> {
  let found = day;
  for (let i = 0; i < 7 && !(await isDue(found)); i++) found = daysFrom(found, step);
  return found;
}

/**
 * The day whose check is the latest one due, and when the next is. Prices are
 * paid for once per `day`, so a league never costs more than one check a day.
 */
export async function priceWindow(now: number, starts: readonly string[], isDue: IsDue = () => true): Promise<{ day: string; next: number }> {
  const today = sportsDay(now);
  const isToday = await isDue(today);
  if (isToday && now >= checkTime(today, starts)) return { day: today, next: checkTime(await checkDay(daysFrom(today, 1), 1, isDue), starts) };
  const day = await checkDay(daysFrom(today, -1), -1, isDue);
  return { day, next: checkTime(isToday ? today : await checkDay(daysFrom(today, 1), 1, isDue), starts) };
}
