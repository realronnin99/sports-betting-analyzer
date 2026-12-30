import { dayStart, sportsDay } from "../../results";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Late enough that most books have posted, early enough to act on. */
const HOURS_BEFORE = 4;
/** 14:00 and 15:00 UTC: morning in the eastern US. */
const EARLIEST = 4 * HOUR;
const NO_GAMES = 5 * HOUR;

/** When to check a league's prices on one sports day: ahead of its typical start, not a lone early game. */
export function checkTime(day: string, starts: readonly string[]): number {
  const open = dayStart(day);
  const today = starts.map((s) => Date.parse(s)).filter((t) => t >= open && t < open + DAY).sort((x, y) => x - y);
  if (!today.length) return open + NO_GAMES;
  return Math.max(open + EARLIEST, today[Math.floor((today.length - 1) / 2)] - HOURS_BEFORE * HOUR);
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
