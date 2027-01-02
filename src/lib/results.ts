import { isTeam, samePlayer, sameStat } from "./names";
import type { Bet, BetLeg, BetResult, LeagueId } from "./types";

/** A finished game, with player statistics by name and then label. */
export interface GameResult {
  startsAt: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  players: Record<string, Record<string, number>>;
}

/** The WNBA isn't on the free plan, and fights have no scores to grade from. */
export const RESULT_LEAGUES: readonly LeagueId[] = ["nfl", "nba", "mlb", "nhl", "ncaaf", "ncaab"];
export const MAX_DAYS_BACK = 9;

const HOUR = 3_600_000;
/** A sports day runs from 10:00 UTC (early morning in the US), so late games stay with their evening. */
export const sportsDay = (time: string | number) => new Date(new Date(time).getTime() - 10 * HOUR).toISOString().slice(0, 10);
export const dayStart = (day: string) => Date.parse(`${day}T10:00:00Z`);
/** Results are requested once, the morning after, when every game is final. */
export const isDayOver = (day: string, now: number) => now >= dayStart(day) + 25 * HOUR;

/** Halves, quarters and similar need scores this doesn't have. */
const PART_OF_GAME = /\b(1st|2nd|3rd|4th|first|second|third|fourth|half|halves|quarter|period|innings?|1h|2h|[1-4]q|q[1-4]|f5|regulation|3-?way|team total|race to|double chance)\b/i;

export type GamePick = { key: "moneyline"; home: boolean } | { key: "spread"; home: boolean; line: number } | { key: "total"; over: boolean; line: number };

const clean = (text: string) => text.replace(/[−–—]/g, "-").replace(/\s+/g, " ").trim();

/** Reads a moneyline, spread or total selection for a game, or null whenever the wording leaves doubt. */
export function parseGamePick(bet: Pick<Bet, "league" | "market" | "selection">, teams: Pick<GameResult, "home" | "away">): GamePick | null {
  const text = clean(bet.selection);
  if (PART_OF_GAME.test(text)) return null;
  const isHome = (team: string) => {
    const [home, away] = [isTeam(bet.league, team, teams.home), isTeam(bet.league, team, teams.away)];
    return home === away ? null : home;
  };
  if (bet.market === "Moneyline") {
    const home = isHome(text.replace(/,? \(?(ml|money ?line|to win)\)?$/i, ""));
    return home === null ? null : { key: "moneyline", home };
  }
  if (bet.market === "Spread") {
    const m = /^(.+?) \(?([+-]\d{1,2}(?:\.5)?|pk|pick|pick'?em)\)?$/i.exec(text);
    const home = m ? isHome(m[1]) : null;
    return m && home !== null ? { key: "spread", home, line: /^p/i.test(m[2]) ? 0 : Number(m[2]) } : null;
  }
  if (bet.market === "Total") {
    const m = /^(over|under) (\d{1,3}(?:\.5)?)( (points|runs|goals))?$/i.exec(text);
    return m ? { key: "total", over: /^o/i.test(m[1]), line: Number(m[2]) } : null;
  }
  return null;
}

/** Reads "Josh Allen Over 249.5, Passing Yards" or "Josh Allen 250+, Passing Yards". `line` is whole for "250+". */
export function parsePropPick(selection: string): { player: string; stat: string; over: boolean; line: number; atLeast: boolean } | null {
  const text = clean(selection);
  if (PART_OF_GAME.test(text)) return null;
  const line = /^(.+?),? (over|under) (\d{1,3}(?:\.5)?),? (.+)$/i.exec(text);
  if (line) return { player: line[1], stat: line[4], over: /^o/i.test(line[2]), line: Number(line[3]), atLeast: false };
  const atLeast = /^(.+?),? (\d{1,3})\+,? (.+)$/.exec(text);
  return atLeast && { player: atLeast[1], stat: atLeast[3], over: true, line: Number(atLeast[2]), atLeast: true };
}

/** Decides a bet from a final score, or null whenever the wording leaves doubt. */
export function gradeBet(bet: Pick<Bet, "league" | "market" | "selection">, game: GameResult): Exclude<BetResult, "pending"> | null {
  const text = clean(bet.selection);
  if (PART_OF_GAME.test(text)) return null;
  const from = (x: number) => (x > 0 ? "won" : x < 0 ? "lost" : "push");
  const pick = parseGamePick(bet, game);
  if (pick) {
    const [margin, total] = [game.homeScore - game.awayScore, game.homeScore + game.awayScore];
    if (pick.key === "total") return from(pick.over ? total - pick.line : pick.line - total);
    return from((pick.home ? margin : -margin) + (pick.key === "spread" ? pick.line : 0));
  }
  if (bet.market === "Player prop") {
    const prop = parsePropPick(text);
    if (!prop) return null;
    const players = Object.keys(game.players).filter((p) => samePlayer(p, prop.player));
    if (players.length !== 1) return null;
    const stats = game.players[players[0]];
    const labels = Object.keys(stats).filter((s) => sameStat(s, prop.stat));
    if (labels.length !== 1) return null;
    const value = stats[labels[0]];
    // A zero can also mean the player sat out, which books usually void.
    if (value === 0) return null;
    if (prop.atLeast) return value >= prop.line ? "won" : "lost";
    return from(prop.over ? value - prop.line : prop.line - value);
  }
  return null;
}

type Selection = Pick<Bet, "league" | "market" | "selection" | "event" | "placedAt" | "startsAt">;

/** Whether a code such as "MARY" could stand for "Maryland Terrapins": its letters start the name and follow in order. */
function fitsCode(code: string, name: string): boolean {
  if (!/^[A-Z]{3,5}$/.test(code)) return false;
  const letters = name.toUpperCase();
  let at = letters.startsWith(code[0]) ? 0 : -1;
  for (const letter of code.slice(1)) if (at >= 0) at = letters.indexOf(letter, at + 1);
  return at >= 0;
}

/** Whether the pick's game, such as "BUF @ KC", is this one. */
export function isGame(pick: Pick<Bet, "league" | "event">, game: Pick<GameResult, "home" | "away">): boolean {
  const sides = pick.event.split(/ (?:@|at|vs?\.?) /i);
  if (sides.length !== 2) return false;
  const isCollege = pick.league === "ncaaf" || pick.league === "ncaab";
  const pair = (x: string, y: string) => {
    const [away, home] = [isTeam(pick.league, x, game.away), isTeam(pick.league, y, game.home)];
    // Slips shorten schools in their own ways, so a code only has to fit when the other team is certain.
    return (away || (home && isCollege && fitsCode(x, game.away))) && (home || (away && isCollege && fitsCode(y, game.home)));
  };
  return pair(sides[0], sides[1]) || pair(sides[1], sides[0]);
}

/** Whether a listed game is the one the pick is on, going by its start time when that's known. */
export function isPickedGame(pick: Selection, game: Pick<GameResult, "startsAt" | "home" | "away">): boolean {
  const start = Date.parse(game.startsAt);
  const placed = Date.parse(pick.placedAt);
  const fits = pick.startsAt ? Math.abs(start - Date.parse(pick.startsAt)) < 4 * HOUR : start > placed - 6 * HOUR && start < placed + 8 * 24 * HOUR;
  return fits && isGame(pick, game);
}

/** Days on which the pick's game may have been played, oldest first. */
function candidateDays(pick: Selection, now: number): string[] {
  if (!RESULT_LEAGUES.includes(pick.league) || !pick.event) return [];
  if (!["Moneyline", "Spread", "Total", "Player prop"].includes(pick.market)) return [];
  // College basketball comes with final scores only.
  if (pick.league === "ncaab" && pick.market === "Player prop") return [];
  const oldest = sportsDay(now - MAX_DAYS_BACK * 24 * HOUR);
  const usable = (day: string) => day >= oldest && isDayOver(day, now);
  if (pick.startsAt) return [sportsDay(pick.startsAt)].filter(usable);
  // Baseball teams meet several days running, so the date has to be known.
  if (pick.league === "mlb") return [];
  const first = dayStart(sportsDay(pick.placedAt));
  return Array.from({ length: 8 }, (_, i) => sportsDay(first + i * 24 * HOUR)).filter(usable);
}

const isOurs = (bet: Bet) => bet.result === "pending" && !bet.fromSampleData && bet.settledBy !== "you";
/** A parlay's picks as separate bets. Their start times aren't known. */
const legPicks = (bet: Bet) => (bet.legs ?? []).map((leg) => ({ ...leg, placedAt: bet.placedAt }));

export function daysToCheck(bet: Bet, now: number): string[] {
  if (!isOurs(bet)) return [];
  if (bet.market !== "Parlay") return candidateDays(bet, now);
  return [...new Set(legPicks(bet).filter((l) => l.result === "pending").flatMap((l) => candidateDays(l, now)))].sort();
}

type Load = (league: LeagueId, day: string) => Promise<GameResult[] | null>;

async function gradePick(pick: Selection, now: number, load: Load) {
  for (const day of candidateDays(pick, now)) {
    const games = await load(pick.league, day);
    // An unread day could hold the real game, so don't skip ahead to a later one.
    if (!games) return null;
    const found = games.filter((g) => isGame(pick, g) && (pick.startsAt || Date.parse(g.startsAt) > Date.parse(pick.placedAt) - 6 * HOUR));
    if (found.length) return found.length === 1 ? gradeBet(pick, found[0]) : null;
  }
  return null;
}

/** One loss sinks a parlay. A pushed pick changes the payout, so that's left to the person. */
export function parlayResult(legs: BetLeg[]): BetResult {
  if (legs.some((l) => l.result === "lost")) return "lost";
  return legs.length > 1 && legs.every((l) => l.result === "won") ? "won" : "pending";
}

/** Grades what it can and returns only the bets that changed. `load` returns null when a day isn't available. */
export async function settleBets(bets: Bet[], now: number, load: Load): Promise<Bet[]> {
  const changed: Bet[] = [];
  for (const bet of bets.filter(isOurs)) {
    let result: BetResult = "pending";
    let legs = bet.legs;
    if (bet.market === "Parlay") {
      if (!legs?.length) continue;
      const graded: BetLeg[] = [];
      for (const [i, pick] of legPicks(bet).entries()) {
        graded.push({ ...legs[i], result: pick.result !== "pending" ? pick.result : (await gradePick(pick, now, load)) ?? "pending" });
      }
      if (graded.every((l, i) => l.result === legs![i].result) && parlayResult(graded) === "pending") continue;
      legs = graded;
      result = parlayResult(graded);
    } else {
      result = (await gradePick(bet, now, load)) ?? "pending";
      if (result === "pending") continue;
    }
    changed.push({ ...bet, ...(legs ? { legs } : {}), result, ...(result === "pending" ? {} : { settledAt: new Date(now).toISOString(), settledBy: "app" as const }) });
  }
  return changed;
}
