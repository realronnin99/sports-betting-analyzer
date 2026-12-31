import { isMine } from "./books";
import { matchup } from "./matchup";
import { summarize, type BetSummary } from "./bets";
import { marketSide } from "./closing";
import type { TeamColors } from "./color";
import { gameMarket, MARKET_KEYS, type MarketKey, type TwoWay } from "./market";
import { americanToDecimal, decimalToAmerican, expectedValue, formatLine, removeVig } from "./odds";
import { MAX_DAYS_BACK } from "./results";
import { mean } from "./stats";
import { teamColors } from "./team-colors";
import type { Bet, BetMarket, Game, GameDetail, LeagueId } from "./types";

/** Leagues whose results fit the free data plan, so every pick shown can also be graded. */
export const VALUE_LEAGUES: readonly LeagueId[] = ["nfl", "nba", "mlb", "nhl"];
export const MIN_EDGE = 0.02;
/** A price this far from every other book is usually a mistake or out of date. */
export const MAX_EDGE = 0.08;
export const MIN_OTHER_BOOKS = 3;
export const MAX_PICKS = 5;
export const RECORD_STAKE = 10;
/** The average is least reliable for big favorites and long shots. */
const MAX_ABS_ODDS = 250;
const HOURS_AHEAD = 24;
/** An old price that looks good has usually just been left behind by the market. */
export const MAX_PRICE_AGE_HOURS = 8;
/** Sample games never start sooner than tomorrow. */
export const SAMPLE_HOURS_AHEAD = 48;

const MARKET: Record<MarketKey, BetMarket> = { moneyline: "Moneyline", spread: "Spread", total: "Total" };

export interface ValuePick {
  /** One pick per game, so this is the game's id. */
  id: string;
  league: LeagueId;
  event: string;
  startsAt: string;
  market: BetMarket;
  selection: string;
  /** The team picked, or null for a total. */
  team: { abbr: string; colors: TeamColors | null } | null;
  book: string;
  odds: number;
  /** Average no-margin price of the other books. */
  fairOdds: number;
  otherBooks: number;
  /** How much the price beats that average, per 1 staked. */
  edge: number;
}

export function selectionText(game: Game, market: MarketKey, side: "a" | "b", line = 0): string {
  if (market === "total") return `${side === "a" ? "Over" : "Under"} ${line}`;
  const team = side === "a" ? game.home : game.away;
  return market === "moneyline" ? team.abbr : `${team.abbr} ${formatLine(side === "a" ? line : -line)}`;
}

/** The best price on one side against the other books' average at the same line. */
function edgeFor(quotes: TwoWay[], side: "a" | "b", mine: readonly string[]) {
  const best = quotes.filter((q) => isMine(q.bookName, mine)).reduce<TwoWay | null>((x, y) => (!x || americanToDecimal(y[side]) > americanToDecimal(x[side]) ? y : x), null);
  const others = quotes.filter((q) => q !== best);
  if (!best || others.length < MIN_OTHER_BOOKS) return null;
  const fair = mean(others.map((q) => removeVig(q.a, q.b)[side]));
  return { best, fair, edge: expectedValue(fair, best[side]), otherBooks: others.length };
}

/** Best-priced bets on one game, best first. `compared` is false when too few books share a line. */
function gamePicks({ game, odds }: GameDetail, mine: readonly string[]): { picks: ValuePick[]; compared: boolean } {
  let compared = false;
  const picks = MARKET_KEYS.flatMap((key) => {
    const quotes = gameMarket(odds, key);
    return [...new Set(quotes.map((q) => q.line))].flatMap((line) => (["a", "b"] as const).flatMap((side): ValuePick[] => {
      const found = edgeFor(quotes.filter((q) => q.line === line), side, mine);
      if (!found) return [];
      compared = true;
      if (found.edge < MIN_EDGE || found.edge > MAX_EDGE || Math.abs(found.best[side]) > MAX_ABS_ODDS) return [];
      const team = side === "a" ? game.home : game.away;
      return [{
        id: game.id, league: game.league, event: matchup(game), startsAt: game.startsAt,
        market: MARKET[key], selection: selectionText(game, key, side, line),
        team: key === "total" ? null : { abbr: team.abbr, colors: teamColors(team) },
        book: found.best.bookName, odds: found.best[side], fairOdds: decimalToAmerican(1 / found.fair), otherBooks: found.otherBooks, edge: found.edge,
      }];
    }));
  });
  return { picks: picks.sort((x, y) => y.edge - x.edge), compared };
}

export interface ValueScan {
  /** At most one per game. */
  picks: ValuePick[];
  /** Games with recent prices that were looked at. */
  checked: number;
  /** How many of those had too few books at the same line. */
  thin: number;
  /** Leagues with games soon whose prices are too old to judge. */
  waiting: LeagueId[];
}

/** With `mine`, only finds prices at those sportsbooks, still judged against everyone else's. */
export function scanValue(games: GameDetail[], now: number, hoursAhead = HOURS_AHEAD, mine: readonly string[] = []): ValueScan {
  const soon = games.filter(({ game, odds }) => {
    const wait = Date.parse(game.startsAt) - now;
    return odds.length > 0 && VALUE_LEAGUES.includes(game.league) && wait > 0 && wait <= hoursAhead * 3_600_000;
  });
  const isRecent = (d: GameDetail) => !d.pricesAt || now - Date.parse(d.pricesAt) <= MAX_PRICE_AGE_HOURS * 3_600_000;
  const recent = soon.filter(isRecent).map((d) => gamePicks(d, mine));
  return {
    picks: recent.flatMap((g) => g.picks.slice(0, 1)).sort((x, y) => y.edge - x.edge || x.id.localeCompare(y.id)).slice(0, MAX_PICKS),
    checked: recent.length,
    thin: recent.filter((g) => !g.compared).length,
    waiting: VALUE_LEAGUES.filter((l) => soon.some((d) => d.game.league === l && !isRecent(d))),
  };
}

/** How a pick compared with the other books shortly before its game. */
export interface PickClose {
  /** The pick was still better than their average price or line. */
  beat: boolean;
  /** By how much, per 1 staked. Left out when the line had moved. */
  edge?: number;
}

export type RecordedPick = Bet & { close?: PickClose };

/** Judges a pick against prices from just before the game, or null when too few books list it. */
export function judgeClose(pick: Bet, { game, odds }: GameDetail): PickClose | null {
  const place = marketSide(pick, game);
  if (!place) return null;
  const { key, side, line } = place;
  const others = gameMarket(odds, key).filter((q) => q.bookName !== pick.book);
  const same = others.filter((q) => (q.line ?? 0) === line);
  if (same.length >= MIN_OTHER_BOOKS) {
    const edge = expectedValue(mean(same.map((q) => removeVig(q.a, q.b)[side])), pick.odds);
    return { beat: edge > 0, edge };
  }
  if (key === "moneyline" || others.length < MIN_OTHER_BOOKS) return null;
  const lines = others.map((q) => q.line ?? 0).sort((x, y) => x - y);
  const middle = lines[Math.floor((lines.length - 1) / 2)];
  if (middle === line) return null;
  // A favorite's spread falls and a total rises as that side gets more likely.
  const towardA = key === "total" ? middle > line : middle < line;
  return { beat: towardA === (side === "a") };
}

/** Picks starting soon enough that prices are nearly final. */
const CLOSE_MINUTES = 100;
export const needsClose = (pick: RecordedPick, now: number): boolean => {
  const wait = Date.parse(pick.startsAt ?? "") - now;
  return pick.result === "pending" && !pick.close && wait > 0 && wait <= CLOSE_MINUTES * 60_000;
};

export function summarizeClose(record: RecordedPick[]) {
  const closes = record.flatMap((p) => (p.close ? [p.close] : []));
  const edges = closes.flatMap((c) => (c.edge === undefined ? [] : [c.edge]));
  return closes.length ? { picks: closes.length, beat: closes.filter((c) => c.beat).length, average: edges.length ? mean(edges) : null } : null;
}

/**
 * Adds picks that aren't recorded yet, as made-up equal bets. A recorded pick is
 * never replaced, so a later, better price can't improve the record. Returns the
 * same array when nothing is new.
 */
export function recordPicks(record: RecordedPick[], picks: ValuePick[], now: number): RecordedPick[] {
  const known = new Set(record.map((b) => b.id));
  const added = picks.filter((p) => !known.has(p.id) && Date.parse(p.startsAt) > now).map((p): Bet => ({
    id: p.id, league: p.league, event: p.event, market: p.market, selection: p.selection, book: p.book, odds: p.odds,
    stake: RECORD_STAKE, result: "pending", placedAt: new Date(now).toISOString(), startsAt: p.startsAt,
  }));
  return added.length ? [...added, ...record] : record;
}

/** Results are only looked up for so long; after that a pick stays ungraded. */
export const isUngraded = (pick: Bet, now: number) =>
  pick.result === "pending" && Date.parse(pick.startsAt ?? pick.placedAt) < now - (MAX_DAYS_BACK + 1) * 86_400_000;

export interface RecordSummary extends BetSummary {
  waiting: number;
  ungraded: number;
}

export function summarizeRecord(record: Bet[], now: number): RecordSummary {
  const ungraded = record.filter((b) => isUngraded(b, now)).length;
  const s = summarize(record);
  return { ...s, waiting: s.pending - ungraded, ungraded };
}

