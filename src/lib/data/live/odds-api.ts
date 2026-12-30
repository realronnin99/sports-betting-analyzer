import { isValidAmerican } from "../../odds";
import type { BookOdds, GameDetail, LeagueId, Team } from "../../types";
import { shortName } from "./teams";

/** Maps The Odds API (v4) responses into the app's types. No network access here. */

export const SPORT_KEYS: Record<LeagueId, string> = {
  nfl: "americanfootball_nfl",
  nba: "basketball_nba",
  mlb: "baseball_mlb",
  nhl: "icehockey_nhl",
  ncaaf: "americanfootball_ncaaf",
  ncaab: "basketball_ncaab",
  wnba: "basketball_wnba",
  mma: "mma_mixed_martial_arts",
};

/** Books licensed in US states. The feed also lists offshore books, which are left out. */
export const BOOK_NAMES: Record<string, string> = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
  betmgm: "BetMGM",
  williamhill_us: "Caesars",
  betrivers: "BetRivers",
  fanatics: "Fanatics",
};

type Json = Record<string, unknown>;
const isObject = (x: unknown): x is Json => typeof x === "object" && x !== null && !Array.isArray(x);
const list = (x: unknown): Json[] => (Array.isArray(x) ? x.filter(isObject) : []);

function outcomes(book: Json, key: string) {
  const market = list(book.markets).find((m) => m.key === key);
  return (name: string) => {
    const o = list(market?.outcomes).find((x) => x.name === name);
    if (!o || typeof o.price !== "number" || !isValidAmerican(o.price)) return null;
    return { price: o.price, point: typeof o.point === "number" ? o.point : null };
  };
}

function mapBook(book: Json, home: string, away: string): BookOdds | null {
  const bookId = String(book.key);
  if (!Object.hasOwn(BOOK_NAMES, bookId)) return null;
  const ml = outcomes(book, "h2h");
  const sp = outcomes(book, "spreads");
  const to = outcomes(book, "totals");
  const odds: BookOdds = { bookId, bookName: BOOK_NAMES[bookId] };
  const [mh, ma] = [ml(home), ml(away)];
  if (mh && ma) odds.moneyline = { home: mh.price, away: ma.price };
  const [sh, sa] = [sp(home), sp(away)];
  // The two sides must mirror each other, or they aren't one market.
  if (sh && sa && sh.point !== null && sa.point !== null && sh.point + sa.point === 0) {
    odds.spread = { homeLine: sh.point, home: sh.price, away: sa.price };
  }
  const [over, under] = [to("Over"), to("Under")];
  if (over && under && over.point !== null && over.point === under.point) {
    odds.total = { line: over.point, over: over.price, under: under.price };
  }
  return odds.moneyline || odds.spread || odds.total ? odds : null;
}

/** One entry of the free schedule. */
export interface Scheduled { id: string; startsAt: string; home: string; away: string }

export function mapSchedule(data: unknown): Scheduled[] {
  if (!Array.isArray(data)) throw new Error("No schedule");
  return list(data).flatMap(({ id, commence_time: startsAt, home_team: home, away_team: away }) =>
    typeof id === "string" && typeof startsAt === "string" && !Number.isNaN(Date.parse(startsAt)) && typeof home === "string" && typeof away === "string" ? [{ id, startsAt, home, away }] : []);
}

const mapTeam = (league: LeagueId, name: string, abbr = shortName(league, name)): Team => ({ id: `${league}-${name}`, league, name, abbr });
function mapSides(league: LeagueId, homeName: string, awayName: string): { home: Team; away: Team } {
  const [home, away] = [mapTeam(league, homeName), mapTeam(league, awayName)];
  // Two fighters can share a surname.
  return home.abbr === away.abbr ? { home: mapTeam(league, homeName, homeName), away: mapTeam(league, awayName, awayName) } : { home, away };
}

/** Scheduled games between `now` and `until` that no listed book had a price for, so they don't look missing. */
export function unpricedGames(league: LeagueId, schedule: Scheduled[], priced: GameDetail[], now: number, until: number, nextCheck: number): GameDetail[] {
  const known = new Set(priced.map((g) => g.game.id));
  return schedule.flatMap((s): GameDetail[] => {
    const id = `${league}_${s.id}`;
    const start = Date.parse(s.startsAt);
    if (known.has(id) || !(start > now && start < until)) return [];
    return [{
      game: { id, league, startsAt: s.startsAt, ...mapSides(league, s.home, s.away) }, odds: [], homeLog: [], awayLog: [],
      ...(nextCheck < start ? { pricesDue: new Date(nextCheck).toISOString() } : {}),
    }];
  });
}

/**
 * Books list every pairing a playoff round could produce, so a team can have
 * several opponents at one time. At most one of those games will be played.
 */
export function markPossible(games: GameDetail[]): GameDetail[] {
  const opponents = new Map<string, Set<string>>();
  const sides = ({ game: g }: GameDetail) => [[`${g.home.id} ${g.startsAt}`, g.away.id], [`${g.away.id} ${g.startsAt}`, g.home.id]];
  for (const [team, opponent] of games.flatMap(sides)) opponents.set(team, (opponents.get(team) ?? new Set()).add(opponent));
  return games.map((g) => (sides(g).some(([team]) => opponents.get(team)!.size > 1) ? { ...g, isPossible: true } : g));
}

export interface OddsSnapshot {
  games: GameDetail[];
  /** Most recent time any listed book's prices were checked. */
  updatedAt: string | null;
}

/**
 * Keeps games that haven't started and have at least one usable price. With
 * `hoursAfterStart`, also started ones, but only with prices from before the start.
 */
export function mapOdds(league: LeagueId, data: unknown, now: Date, hoursAfterStart = 0): OddsSnapshot {
  if (!Array.isArray(data)) throw new Error("The Odds API returned an unexpected response");
  let updatedAt: string | null = null;
  const games = list(data).flatMap((e): GameDetail[] => {
    const { id, commence_time: startsAt, home_team: homeName, away_team: awayName } = e;
    if (typeof id !== "string" || typeof startsAt !== "string" || typeof homeName !== "string" || typeof awayName !== "string") return [];
    const start = Date.parse(startsAt);
    if (!(start > now.getTime() - hoursAfterStart * 3_600_000)) return [];
    const odds = list(e.bookmakers).flatMap((b) => {
      if (start <= now.getTime() && !(typeof b.last_update === "string" && Date.parse(b.last_update) <= start)) return [];
      const mapped = mapBook(b, homeName, awayName);
      if (mapped && typeof b.last_update === "string" && (!updatedAt || b.last_update > updatedAt)) updatedAt = b.last_update;
      return mapped ? [mapped] : [];
    });
    if (!odds.length) return [];
    odds.sort((x, y) => x.bookName.localeCompare(y.bookName));
    return [{ game: { id: `${league}_${id}`, league, startsAt, ...mapSides(league, homeName, awayName) }, odds, homeLog: [], awayLog: [] }];
  });
  return { games: games.sort((x, y) => x.game.startsAt.localeCompare(y.game.startsAt)), updatedAt };
}
