import { isValidAmerican } from "../../odds";
import type { Game, LeagueId, PropBookOdds, StatKind } from "../../types";

/**
 * Maps SportsGameOdds (v2) events into a compact form that is cheap to cache.
 * Field names follow the vendor's official `sports-odds-api` type definitions.
 * No network access here.
 */

/** US-licensed books, in the vendor's spelling. */
export const PROP_BOOKS: Record<string, string> = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
  betmgm: "BetMGM",
  caesars: "Caesars",
  espnbet: "ESPN BET",
  fanatics: "Fanatics",
  betrivers: "BetRivers",
};

/** Clearer labels than the generated ones, most popular first. Other statistics still appear, after these. */
const LABELS: Record<string, string> = {
  passing_yards: "Passing yards",
  rushing_yards: "Rushing yards",
  receiving_yards: "Receiving yards",
  receiving_receptions: "Receptions",
  passing_touchdowns: "Passing TDs",
  points: "Points",
  rebounds: "Rebounds",
  assists: "Assists",
  threePointersMade: "Three-pointers",
  "points+rebounds+assists": "Points + rebounds + assists",
  pitching_strikeouts: "Strikeouts (pitcher)",
  batting_hits: "Hits",
  batting_totalBases: "Total bases",
  batting_homeRuns: "Home runs",
  shots_onGoal: "Shots on goal",
  goalie_saves: "Saves",
};
const PRIORITY = Object.keys(LABELS);

export function statLabel(statId: string): string {
  if (Object.hasOwn(LABELS, statId)) return LABELS[statId];
  const text = statId
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .replaceAll("+", " + ")
    .toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const statKind = (statId: string): StatKind => (/yards/i.test(statId) ? "continuous" : "count");

/** [book id, line, over price, under price] */
type Quote = [string, number, number, number];
export interface CompactProp {
  event: number;
  playerId: string;
  player: string;
  /** Which side the player is on, when known. */
  side: "home" | "away" | null;
  stat: string;
  quotes: Quote[];
}
export interface CompactEvent {
  id: string;
  startsAt: string;
  home: string;
  away: string;
}
export interface PropsSnapshot {
  fetchedAt: string;
  /** Games in the response, which is what the vendor charges for. */
  downloaded: number;
  events: CompactEvent[];
  props: CompactProp[];
}

export type Json = Record<string, unknown>;
export const obj = (x: unknown): Json => (typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Json) : {});
export const text = (x: unknown) => (typeof x === "string" && x ? x : null);
const number = (x: unknown) => (typeof x === "number" || (typeof x === "string" && x.trim() !== "") ? Number(x) : NaN);

/** "LEBRON_JAMES_1_NBA" becomes "Lebron James" when the feed has no proper name. */
export function nameFromId(id: string) {
  return id.replace(/_\d+_[A-Z]+$/, "").split("_").map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(" ");
}

/** The host's cache rejects entries over 2 MB, and an uncached response would be paid for on every visit. */
const MAX_BYTES = 1_700_000;

/**
 * Tolerates bad records: skipping one is better than failing, because the
 * download has already used up part of the monthly allowance.
 */
export function mapProps(data: unknown[], now: Date): PropsSnapshot {
  const events: CompactEvent[] = [];
  const props: CompactProp[] = [];
  for (const raw of data) {
    const e = obj(raw);
    const status = obj(e.status);
    const [home, away] = [obj(obj(e.teams).home), obj(obj(e.teams).away)];
    const teamName = (t: Json) => text(obj(t.names).long) ?? text(obj(t.names).medium) ?? text(obj(t.names).short);
    const [id, startsAt, homeName, awayName] = [text(e.eventID), text(status.startsAt), teamName(home), teamName(away)];
    if (!id || !startsAt || Number.isNaN(Date.parse(startsAt)) || !homeName || !awayName || status.cancelled === true) continue;

    const sides = new Map<string, { over?: Json; under?: Json; playerId: string; stat: string }>();
    for (const value of Object.values(obj(e.odds))) {
      const o = obj(value);
      const [playerId, stat, side] = [text(o.playerID), text(o.statID), o.sideID];
      if (!playerId || !stat || o.betTypeID !== "ou" || o.periodID !== "game" || (side !== "over" && side !== "under")) continue;
      if (/fantasy/i.test(stat)) continue;
      const key = `${playerId}|${stat}`;
      const pair = sides.get(key) ?? { playerId, stat };
      pair[side] = obj(o.byBookmaker);
      sides.set(key, pair);
    }

    const index = events.length;
    let used = false;
    for (const { over, under, playerId, stat } of sides.values()) {
      if (!over || !under) continue;
      const quotes = Object.keys(PROP_BOOKS).flatMap((book): Quote[] => {
        const [a, b] = [obj(over[book]), obj(under[book])];
        const [line, other, pa, pb] = [number(a.overUnder), number(b.overUnder), number(a.odds), number(b.odds)];
        // Both sides must be open at the same line to be one market.
        if (a.available === false || b.available === false || !Number.isFinite(line) || line !== other) return [];
        return isValidAmerican(pa) && isValidAmerican(pb) ? [[book, line, pa, pb]] : [];
      });
      if (!quotes.length) continue;
      const player = obj(obj(e.players)[playerId]);
      const full = [text(player.firstName), text(player.lastName)].filter(Boolean).join(" ");
      const teamId = text(player.teamID);
      props.push({
        event: index, playerId, stat, quotes,
        player: text(player.name) ?? (full || nameFromId(playerId)),
        side: teamId && teamId === home.teamID ? "home" : teamId && teamId === away.teamID ? "away" : null,
      });
      used = true;
    }
    if (used) events.push({ id, startsAt, home: homeName, away: awayName });
  }

  const rank = (p: CompactProp) => (PRIORITY.indexOf(p.stat) + PRIORITY.length + 1) % (PRIORITY.length + 1);
  props.sort((x, y) => rank(x) - rank(y) || events[x.event].startsAt.localeCompare(events[y.event].startsAt));
  let bytes = 0;
  const kept = props.filter((p) => (bytes += JSON.stringify(p).length + 1) <= MAX_BYTES);
  return { fetchedAt: now.toISOString(), downloaded: data.length, events, props: kept };
}

export const toBookOdds = (quotes: Quote[]): PropBookOdds[] =>
  quotes.map(([bookId, line, over, under]) => ({ bookId, bookName: PROP_BOOKS[bookId] ?? bookId, line, over, under }));

const simple = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Finds the same game in the odds feed, which has its own ids. */
export function matchGame(event: CompactEvent, games: Game[]): Game | null {
  const [home, away, at] = [simple(event.home), simple(event.away), Date.parse(event.startsAt)];
  return (
    games
      .filter((g) => simple(g.home.name) === home && simple(g.away.name) === away)
      .map((game) => ({ game, gap: Math.abs(Date.parse(game.startsAt) - at) }))
      .filter((x) => x.gap < 12 * 3_600_000)
      .sort((x, y) => x.gap - y.gap)[0]?.game ?? null
  );
}

/** Vendor league codes happen to be our ids in capitals. */
export const leagueCode = (league: LeagueId) => league.toUpperCase();
