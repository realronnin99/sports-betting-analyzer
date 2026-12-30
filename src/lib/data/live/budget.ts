import { loadUsage } from "./usage";

/** What the daily props and results use on a busy day across all leagues. */
const GAMES_PER_DAY = 58;

/** Whether a download would leave enough of the month's games for every visitor's daily props and results. */
export function canSpareGames(left: number, cost: number, now: Date): boolean {
  const daysLeft = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate() - now.getUTCDate() + 1;
  return left - cost >= daysLeft * GAMES_PER_DAY;
}

/** Only a plan with a known limit needs saving. If usage can't be read, don't risk it. */
export async function hasSpareGames(cost: number): Promise<boolean> {
  const { used, limit } = (await loadUsage())[1];
  return used !== null && (limit === null || canSpareGames(limit - used, cost, new Date()));
}
