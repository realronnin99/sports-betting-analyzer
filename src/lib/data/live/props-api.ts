import { schoolOf } from "../../team-colors";
import { isValidAmerican } from "../../odds";
import type { Game, GameLines, LeagueId, LineAlts, PropBookOdds, StatKind } from "../../types";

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
  thescorebet: "theScore Bet",
  espnbet: "theScore Bet",
  fanatics: "Fanatics",
  betrivers: "BetRivers",
  bet365: "bet365",
};
/** ESPN BET became theScore Bet, and the feed may use either id for it, or both. */
const BOOK_IDS = Object.keys(PROP_BOOKS).filter((id) => id !== "espnbet");
const at = (books: Json, id: string): Json => obj(books[id] ?? (id === "thescorebet" ? books.espnbet : undefined));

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
/** [book id, its other lines] */
type Alts = [string, LineAlts["lines"]];
export interface CompactProp {
  event: number;
  playerId: string;
  player: string;
  /** Which side the player is on, when known. */
  side: "home" | "away" | null;
  stat: string;
  quotes: Quote[];
  alts?: Alts[];
}
export interface CompactEvent {
  id: string;
  startsAt: string;
  home: string;
  away: string;
  /** The game's own spreads and totals. */
  spread?: Alts[];
  total?: Alts[];
  /** Prices on who wins, as [book id, home, away]. Copies saved before 2026-12-31 lack them. */
  win?: [string, number, number][];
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

/** Far-off lines are long shots nobody needs, and every line takes up space. */
const MAX_ALTS = 12;

/** A book's lines besides its main one, closest to the main line first. */
function otherLines(over: Json, under: Json, main: number, isSpread = false): LineAlts["lines"] {
  const lines = new Map<number, LineAlts["lines"][number]>();
  for (const [side, book] of [[1, over], [2, under]] as const) {
    for (const raw of Array.isArray(book.altLines) ? book.altLines : []) {
      const alt = obj(raw);
      // Away spreads are the home spread turned around. Adding 0 keeps "minus zero" out.
      const line = isSpread ? number(alt.spread) * (side === 1 ? 1 : -1) + 0 : number(alt.overUnder);
      const odds = number(alt.odds);
      if (alt.available === false || !Number.isFinite(line) || (!isSpread && line <= 0) || line === main || !isValidAmerican(odds)) continue;
      const entry = lines.get(line) ?? [line, null, null];
      entry[side] = odds;
      lines.set(line, entry);
    }
  }
  return [...lines.values()].sort((x, y) => Math.abs(x[0] - main) - Math.abs(y[0] - main) || x[0] - y[0]).slice(0, MAX_ALTS);
}

/** Each book's prices on one side of a whole game's main bet. */
const gameSide = (odds: Json[], type: "sp" | "ou" | "ml", side: string) =>
  obj(odds.find((o) => !o.playerID && o.statID === "points" && o.periodID === "game" && o.betTypeID === type && o.sideID === side && (type !== "ou" || o.statEntityID === "all"))?.byBookmaker);

function winPrices(odds: Json[]): [string, number, number][] {
  const [home, away] = [gameSide(odds, "ml", "home"), gameSide(odds, "ml", "away")];
  return BOOK_IDS.flatMap((book): [string, number, number][] => {
    const [a, b] = [at(home, book), at(away, book)];
    const [pa, pb] = [number(a.odds), number(b.odds)];
    return a.available !== false && b.available !== false && isValidAmerican(pa) && isValidAmerican(pb) ? [[book, pa, pb]] : [];
  });
}

/** Every spread or total each book has on a game, its main line included. */
function gameLines(odds: Json[], type: "sp" | "ou"): Alts[] {
  const sideOf = (id: string) => gameSide(odds, type, id);
  const [first, second] = type === "sp" ? [sideOf("home"), sideOf("away")] : [sideOf("over"), sideOf("under")];
  return BOOK_IDS.flatMap((book): Alts[] => {
    const [a, b] = [at(first, book), at(second, book)];
    const main = number(type === "sp" ? a.spread : a.overUnder);
    const other = type === "sp" ? -number(b.spread) : number(b.overUnder);
    const [pa, pb] = [number(a.odds), number(b.odds)];
    if (!Number.isFinite(main)) return [];
    const isOpen = a.available !== false && b.available !== false && main === other && isValidAmerican(pa) && isValidAmerican(pb);
    const lines = [...(isOpen ? [[main, pa, pb] as LineAlts["lines"][number]] : []), ...otherLines(a, b, main, type === "sp")];
    return lines.length ? [[book, lines]] : [];
  });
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
      const quotes = BOOK_IDS.flatMap((book): Quote[] => {
        const [a, b] = [at(over, book), at(under, book)];
        const [line, other, pa, pb] = [number(a.overUnder), number(b.overUnder), number(a.odds), number(b.odds)];
        // Both sides must be open at the same line to be one market.
        if (a.available === false || b.available === false || !Number.isFinite(line) || line !== other) return [];
        return isValidAmerican(pa) && isValidAmerican(pb) ? [[book, line, pa, pb]] : [];
      });
      if (!quotes.length) continue;
      const alts = quotes.flatMap(([book, line]): Alts[] => {
        const lines = otherLines(at(over, book), at(under, book), line);
        return lines.length ? [[book, lines]] : [];
      });
      const player = obj(obj(e.players)[playerId]);
      const full = [text(player.firstName), text(player.lastName)].filter(Boolean).join(" ");
      const teamId = text(player.teamID);
      props.push({
        event: index, playerId, stat, quotes, ...(alts.length ? { alts } : {}),
        player: text(player.name) ?? (full || nameFromId(playerId)),
        side: teamId && teamId === home.teamID ? "home" : teamId && teamId === away.teamID ? "away" : null,
      });
      used = true;
    }
    const all = Object.values(obj(e.odds)).map(obj);
    const [spread, total, win] = [gameLines(all, "sp"), gameLines(all, "ou"), winPrices(all)];
    if (used || spread.length || total.length || win.length) events.push({ id, startsAt, home: homeName, away: awayName, ...(spread.length ? { spread } : {}), ...(total.length ? { total } : {}), ...(win.length ? { win } : {}) });
  }

  const rank = (p: CompactProp) => (PRIORITY.indexOf(p.stat) + PRIORITY.length + 1) % (PRIORITY.length + 1);
  props.sort((x, y) => rank(x) - rank(y) || events[x.event].startsAt.localeCompare(events[y.event].startsAt));
  let bytes = JSON.stringify(events).length;
  // Every prop's main lines come first. Its other lines only use what space is left.
  const size = (x: unknown) => JSON.stringify(x).length + 9;
  const kept = props.flatMap(({ alts, ...p }) => ((bytes += size(p)) <= MAX_BYTES ? [{ p, alts }] : []))
    .map(({ p, alts }): CompactProp => (alts && (bytes += size(alts)) <= MAX_BYTES ? { ...p, alts } : p));
  return { fetchedAt: now.toISOString(), downloaded: data.length, events, props: kept };
}

export const toBookOdds = (quotes: Quote[]): PropBookOdds[] =>
  quotes.map(([bookId, line, over, under]) => ({ bookId, bookName: PROP_BOOKS[bookId] ?? bookId, line, over, under }));

export const toAlts = (alts: Alts[]): LineAlts[] => alts.map(([bookId, lines]) => ({ bookName: PROP_BOOKS[bookId] ?? bookId, lines }));

const simple = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** For colleges, one feed says "Florida" where the other says "Florida Gators". */
const sameTeam = (league: LeagueId, x: string, y: string) =>
  simple(x) === simple(y) || ((league === "ncaaf" || league === "ncaab") && schoolOf(x) !== null && schoolOf(x) === schoolOf(y));

/** Finds the same game in the odds feed, which has its own ids. */
export function matchGame(event: CompactEvent, games: Game[]): Game | null {
  const at = Date.parse(event.startsAt);
  return (
    games
      .filter((g) => sameTeam(g.league, event.home, g.home.name) && sameTeam(g.league, event.away, g.away.name))
      .map((game) => ({ game, gap: Math.abs(Date.parse(game.startsAt) - at) }))
      .filter((x) => x.gap < 12 * 3_600_000)
      .sort((x, y) => x.gap - y.gap)[0]?.game ?? null
  );
}

export const toGameLines = (e: CompactEvent, at: string): GameLines => ({ spread: toAlts(e.spread ?? []), total: toAlts(e.total ?? []), win: (e.win ?? []).map(([book, a, b]) => ({ bookId: book, bookName: PROP_BOOKS[book] ?? book, a, b })), at });

/** Vendor league codes happen to be our ids in capitals. */
export const leagueCode = (league: LeagueId) => league.toUpperCase();
