import { matchup } from "./matchup";
import type { TeamColors } from "./color";
import type { Injury } from "./injuries";
import { atMine } from "./books";
import { bestPrice, lineOptions } from "./lines";
import { bestBooks, consensus, propMarket } from "./market";
import { hitRate, projectProp } from "./model/prop";
import type { ProbabilityEstimate } from "./model/game";
import { teamColors } from "./team-colors";
import type { LeagueId, PropMarket } from "./types";

/** The slim version of a prop sent to the browser for lists. */
export interface PropRow {
  id: string;
  player: string;
  position: string;
  team: string;
  colors: TeamColors | null;
  matchup: string;
  league: LeagueId;
  stat: string;
  line: number | null;
  marketOver: number | null;
  projection: number | null;
  modelOver: ProbabilityEstimate | null;
  /** Most favorable line and price on each side. */
  best: { over: BestPrice; under: BestPrice } | null;
  last10: { overs: number; decided: number } | null;
  /** Lines around the usual one, lowest first, with the best price on each side. */
  lines?: RowLine[];
  /** Set when the player may miss the game. */
  injury?: Injury;
}

/** [line, best over price, its book, best under price, its book] */
export type RowLine = [number, number | null, string, number | null, string];
/** Enough to move a line in a list without sending every price. */
const NEARBY = 5;

function nearbyLines(p: PropMarket, usual: number, mine: readonly string[]): RowLine[] {
  const options = lineOptions(p);
  const at = options.findIndex((o) => o.line === usual);
  return options.slice(Math.max(0, at - NEARBY), at + NEARBY + 1).map(({ line, prices }): RowLine => {
    const [over, under] = [bestPrice(prices, "over", mine), bestPrice(prices, "under", mine)];
    return [line, over?.odds ?? null, over?.book ?? "", under?.odds ?? null, under?.book ?? ""];
  });
}

export interface BestPrice {
  book: string;
  line: number;
  odds: number;
}

export function toPropRow(p: PropMarket, withLines = false, mine: readonly string[] = []): PropRow {
  const quotes = propMarket(p.odds);
  const market = consensus(quotes);
  const pick = (side: "a" | "b"): BestPrice => {
    const listed = atMine(quotes, mine, (x) => x.bookName);
    const q = listed.find((x) => bestBooks(listed, side, "total").has(x.bookId))!;
    return { book: q.bookName, line: q.line!, odds: q[side] };
  };
  const projection = projectProp(p.kind, p.log);
  const line = market?.line ?? null;
  const recent = line === null || !p.log.length ? null : hitRate("Last 10", p.log.slice(0, 10), line);
  return {
    id: p.id,
    player: p.player.name,
    position: p.player.position,
    team: p.player.team?.abbr ?? "",
    colors: p.player.team ? teamColors(p.player.team) : null,
    matchup: matchup(p.game),
    league: p.game.league,
    stat: p.stat,
    line,
    marketOver: market?.a ?? null,
    projection: projection?.mean ?? null,
    modelOver: projection && line !== null ? projection.over(line) : null,
    best: quotes.length ? { over: pick("a"), under: pick("b") } : null,
    last10: recent && { overs: recent.overs, decided: recent.games - recent.pushes },
    ...(withLines && line !== null ? { lines: nearbyLines(p, line, mine) } : {}),
  };
}
