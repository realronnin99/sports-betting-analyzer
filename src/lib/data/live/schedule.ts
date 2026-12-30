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
const QUIET_DAYS = 14;

/**
 * Whether a league's prices are paid for on this day. Fights are listed all
 * year, and next season's games months ahead, so daily checks would use up the
 * free plan. An unknown schedule counts as a normal day.
 */
export function isCheckDay(league: LeagueId, day: string, starts: readonly string[]): boolean {
  const open = dayStart(day);
  const weekday = new Date(open).getUTCDay();
  if (league === "mma") return [WEDNESDAY, FRIDAY, SATURDAY].includes(weekday);
  const hasSoon = !starts.length || starts.some((s) => Date.parse(s) >= open && Date.parse(s) < open + QUIET_DAYS * DAY);
  return hasSoon || weekday === WEDNESDAY;
}

/**
 * The day whose check is the latest one due, and when the next is. Prices are
 * paid for once per `day`, so a league never costs more than one check a day.
 */
export function priceWindow(now: number, starts: readonly string[], isDue: (day: string) => boolean = () => true): { day: string; next: number } {
  const dayAt = (offset: number) => sportsDay(now + offset * DAY);
  const isWaiting = isDue(dayAt(0)) && now < checkTime(dayAt(0), starts);
  let [last, next] = [isWaiting || !isDue(dayAt(0)) ? -1 : 0, isWaiting ? 0 : 1];
  while (last > -7 && !isDue(dayAt(last))) last--;
  while (next < 7 && !isDue(dayAt(next))) next++;
  return { day: dayAt(last), next: checkTime(dayAt(next), starts) };
}
