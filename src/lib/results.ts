import { isTeam, samePlayer, sameStat } from "./names";
import type { Bet, BetResult, LeagueId } from "./types";

/** A finished game, with player statistics by name and then label. */
export interface GameResult {
  startsAt: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  players: Record<string, Record<string, number>>;
}

/** College basketball plays 100+ games a day, more than the free plan can cover. */
export const RESULT_LEAGUES: readonly LeagueId[] = ["nfl", "nba", "mlb", "nhl", "ncaaf"];
export const MAX_DAYS_BACK = 9;

const HOUR = 3_600_000;
/** A sports day runs from 10:00 UTC (early morning in the US), so late games stay with their evening. */
export const sportsDay = (time: string | number) => new Date(new Date(time).getTime() - 10 * HOUR).toISOString().slice(0, 10);
export const dayStart = (day: string) => Date.parse(`${day}T10:00:00Z`);
/** Results are requested once, the morning after, when every game is final. */
export const isDayOver = (day: string, now: number) => now >= dayStart(day) + 25 * HOUR;

/** Halves, quarters and similar need scores this doesn't have. */
const PART_OF_GAME = /\b(1st|2nd|3rd|4th|first|second|third|fourth|half|halves|quarter|period|innings?|1h|2h|[1-4]q|q[1-4]|f5|regulation|3-?way|team total|race to|double chance)\b/i;

/** Decides a bet from a final score, or null whenever the wording leaves doubt. */
export function gradeBet(bet: Pick<Bet, "league" | "market" | "selection">, game: GameResult): Exclude<BetResult, "pending"> | null {
  const text = bet.selection.replace(/[−–—]/g, "-").replace(/\s+/g, " ").trim();
  if (PART_OF_GAME.test(text)) return null;
  const from = (x: number) => (x > 0 ? "won" : x < 0 ? "lost" : "push");
  const side = (team: string) => {
    const [home, away] = [isTeam(bet.league, team, game.home), isTeam(bet.league, team, game.away)];
    if (home === away) return null;
    return home ? game.homeScore - game.awayScore : game.awayScore - game.homeScore;
  };

  if (bet.market === "Moneyline") {
    const margin = side(text.replace(/,? \(?(ml|money ?line)\)?$/i, ""));
    return margin === null ? null : from(margin);
  }
  if (bet.market === "Spread") {
    const m = /^(.+?) \(?([+-]\d{1,2}(?:\.5)?|pk|pick|pick'?em)\)?$/i.exec(text);
    const margin = m && side(m[1]);
    return m && margin !== null ? from(margin + (/^p/i.test(m[2]) ? 0 : Number(m[2]))) : null;
  }
  if (bet.market === "Total") {
    const m = /^(over|under) (\d{1,3}(?:\.5)?)( (points|runs|goals))?$/i.exec(text);
    if (!m) return null;
    const over = game.homeScore + game.awayScore - Number(m[2]);
    return from(/^o/i.test(m[1]) ? over : -over);
  }
  if (bet.market === "Player prop") {
    const line = /^(.+?),? (over|under) (\d{1,3}(?:\.5)?),? (.+)$/i.exec(text);
    const atLeast = /^(.+?),? (\d{1,3})\+,? (.+)$/.exec(text);
    if (!line && !atLeast) return null;
    const name = (line ?? atLeast)![1];
    const players = Object.keys(game.players).filter((p) => samePlayer(p, name));
    if (players.length !== 1) return null;
    const stats = game.players[players[0]];
    const labels = Object.keys(stats).filter((s) => sameStat(s, line ? line[4] : atLeast![3]));
    if (labels.length !== 1) return null;
    const value = stats[labels[0]];
    // A zero can also mean the player sat out, which books usually void.
    if (value === 0) return null;
    if (atLeast && !line) return value >= Number(atLeast[2]) ? "won" : "lost";
    const over = value - Number(line![3]);
    return from(/^o/i.test(line![2]) ? over : -over);
  }
  return null;
}

/** Whether the bet's game, such as "BUF @ KC", is this one. */
function isGame(bet: Bet, game: GameResult): boolean {
  const sides = bet.event.split(/ (?:@|at|vs?\.?) /i);
  if (sides.length !== 2) return false;
  const pair = (x: string, y: string) => isTeam(bet.league, x, game.away) && isTeam(bet.league, y, game.home);
  return pair(sides[0], sides[1]) || pair(sides[1], sides[0]);
}

/** Days on which the bet's game may have been played, oldest first. */
export function daysToCheck(bet: Bet, now: number): string[] {
  if (bet.result !== "pending" || bet.fromSampleData || bet.settledBy === "you" || !RESULT_LEAGUES.includes(bet.league)) return [];
  if (!["Moneyline", "Spread", "Total", "Player prop"].includes(bet.market)) return [];
  const oldest = sportsDay(now - MAX_DAYS_BACK * 24 * HOUR);
  const usable = (day: string) => day >= oldest && isDayOver(day, now);
  if (bet.startsAt) return [sportsDay(bet.startsAt)].filter(usable);
  // Baseball teams meet several days running, so the date has to be known.
  if (bet.league === "mlb") return [];
  const first = dayStart(sportsDay(bet.placedAt));
  return Array.from({ length: 8 }, (_, i) => sportsDay(first + i * 24 * HOUR)).filter(usable);
}

/** Grades what it can. `load` returns null when a day's results aren't available. */
export async function settleBets(bets: Bet[], now: number, load: (league: LeagueId, day: string) => Promise<GameResult[] | null>): Promise<Bet[]> {
  const settled: Bet[] = [];
  for (const bet of bets) {
    for (const day of daysToCheck(bet, now)) {
      const games = await load(bet.league, day);
      // An unread day could hold the real game, so don't skip ahead to a later one.
      if (!games) break;
      const found = games.filter((g) => isGame(bet, g) && (bet.startsAt || Date.parse(g.startsAt) > Date.parse(bet.placedAt) - 6 * HOUR));
      if (!found.length) continue;
      const result = found.length === 1 ? gradeBet(bet, found[0]) : null;
      if (result) settled.push({ ...bet, result, settledAt: new Date(now).toISOString(), settledBy: "app" });
      break;
    }
  }
  return settled;
}
