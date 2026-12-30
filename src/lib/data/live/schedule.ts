import { dayStart, sportsDay } from "../../results";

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

/**
 * The day whose check is the latest one due, and when the next is. Prices are
 * paid for once per `day`, so a league never costs more than one check a day.
 */
export function priceWindow(now: number, starts: readonly string[]): { day: string; next: number } {
  const today = sportsDay(now);
  const due = checkTime(today, starts);
  if (now < due) return { day: sportsDay(now - DAY), next: due };
  return { day: today, next: checkTime(sportsDay(now + DAY), starts) };
}
