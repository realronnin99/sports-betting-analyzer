import { matchup } from "./matchup";
import { marketSide } from "./closing";
import { consensus, gameMarket, propMarket, type TwoWay } from "./market";
import { samePlayer, sameStat } from "./names";
import { americanToDecimal, expectedValue, removeVig } from "./odds";
import { isGame, parsePropPick } from "./results";
import { mean } from "./stats";
import { BET_MARKETS, LEAGUE_IDS, type BetLeg, type GameDetail, type PropMarket } from "./types";

/** What's needed to look up a pick's price. Never includes the stake. */
export type CheckPick = Pick<BetLeg, "league" | "event" | "market" | "selection">;

export interface Quote {
  book: string;
  odds: number;
}

export type PickPrice =
  | {
      found: true;
      gameId: string;
      event: string;
      startsAt: string;
      /** Win chance with the books' margin removed, averaged over `books` of them. */
      fair: number;
      books: number;
      /** What a single bet on this side costs on average, per 1 staked, at a typical book. */
      margin: number;
      /** Best price first. */
      quotes: Quote[];
      pricesAt?: string;
    }
  /** `line` is where most books are now, when they've moved. */
  | { found: false; why: "wording" | "name" | "game" | "price" | "line"; line?: number };

export const MAX_CHECK_PICKS = 20;

export function readPicks(x: unknown): CheckPick[] | null {
  if (!Array.isArray(x) || !x.length || x.length > MAX_CHECK_PICKS) return null;
  const picks = x.flatMap((raw): CheckPick[] => {
    const p = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    const league = LEAGUE_IDS.find((l) => l === p.league);
    const market = BET_MARKETS.find((m) => m === p.market);
    if (!league || !market || typeof p.event !== "string" || typeof p.selection !== "string" || !p.selection.trim() || p.event.length > 120 || p.selection.length > 120) return [];
    return [{ league, market, event: p.event, selection: p.selection }];
  });
  return picks.length === x.length ? picks : null;
}

function price(quotes: TwoWay[], side: "a" | "b", line: number, game: GameDetail["game"], pricesAt?: string, isSpread = false): PickPrice {
  const same = quotes.filter((q) => (q.line ?? 0) === line);
  if (!quotes.length) return { found: false, why: "price" };
  if (!same.length) {
    // Lines are stored as side A's, so flip a spread for the other team.
    const usual = consensus(quotes)?.line;
    return { found: false, why: "line", line: usual !== undefined && isSpread && side === "b" ? -usual : usual };
  }
  const fair = same.map((q) => removeVig(q.a, q.b));
  return {
    found: true, gameId: game.id, event: matchup(game), startsAt: game.startsAt,
    fair: mean(fair.map((f) => f[side])), books: same.length, margin: mean(fair.map((f) => f.margin / (1 + f.margin))),
    quotes: same.map((q) => ({ book: q.bookName, odds: q[side] })).sort((x, y) => americanToDecimal(y.odds) - americanToDecimal(x.odds) || x.book.localeCompare(y.book)),
    ...(pricesAt ? { pricesAt } : {}),
  };
}

const hasGame = (event: string) => event.split(/ (?:@|at|vs?\.?) /i).length === 2;
const byStart = (x: { startsAt: string }, y: { startsAt: string }) => x.startsAt.localeCompare(y.startsAt);

/** Finds a pick among today's prices. `propsAt` is when the props were downloaded. */
export function pricePick(pick: CheckPick, games: GameDetail[], props: PropMarket[], now: number, propsAt?: string): PickPrice {
  const isNext = (g: GameDetail["game"]) => g.league === pick.league && Date.parse(g.startsAt) > now && (!hasGame(pick.event) || isGame(pick, { home: g.home.name, away: g.away.name }));
  if (pick.market === "Player prop") {
    const want = parsePropPick(pick.selection);
    if (!want) return { found: false, why: "wording" };
    // The team or matchup may be missing from a slip, but the player's name must match just one person.
    const found = props.filter((p) => isNext(p.game) && samePlayer(p.player.name, want.player) && sameStat(p.stat, want.stat)).sort((x, y) => byStart(x.game, y.game));
    if (!found.length) return { found: false, why: "price" };
    if (new Set(found.map((p) => p.player.id)).size > 1) return { found: false, why: "wording" };
    // "250 or more" is the same bet as over 249.5.
    return price(propMarket(found[0].odds), want.over ? "a" : "b", want.atLeast ? want.line - 0.5 : want.line, found[0].game, propsAt);
  }
  if (pick.market !== "Moneyline" && pick.market !== "Spread" && pick.market !== "Total") return { found: false, why: "wording" };
  // A team is enough to find its game, but "Over 47.5" isn't.
  if (!hasGame(pick.event) && pick.market === "Total") return { found: false, why: "game" };
  const listed = games.filter((d) => isNext(d.game)).sort((x, y) => byStart(x.game, y.game));
  const named = listed.filter((d) => marketSide(pick, d.game));
  // A team's next game is the one meant, but two fighters can share a surname.
  if (pick.league === "mma" && named.length > 1) return { found: false, why: "name" };
  const detail = named[0];
  if (!detail) return { found: false, why: listed.length && hasGame(pick.event) ? "wording" : "game" };
  const place = marketSide(pick, detail.game)!;
  return price(gameMarket(detail.odds, place.key), place.side, place.line, detail.game, detail.pricesAt, place.key === "spread");
}

export type Verdict = "better" | "typical" | "poor" | "suspicious";

export interface SlipReport {
  /** Fair chance that every pick wins, or null when that can't be worked out. */
  fair: number | null;
  /** Average result per 1 staked at the slip's odds. */
  edge: number | null;
  verdict: Verdict | null;
  /** For a parlay: what betting the picks one by one would cost on average, per 1 staked. */
  singlesEdge: number | null;
  /** Two picks on one game affect each other, so their chances can't just be multiplied. */
  sameGame: boolean;
}

/** A standard −110 bet on an even game costs 4.5%. */
const TYPICAL_COST = 0.065;
/** Further above fair than this usually means a wrong line, an old price or a boost. */
const SUSPICIOUS = 0.1;

export function reportSlip(prices: PickPrice[], odds: number): SlipReport {
  const found = prices.filter((p) => p.found);
  const isParlay = prices.length > 1;
  const sameGame = new Set(found.map((p) => p.gameId)).size < found.length;
  if (!prices.length || found.length < prices.length || sameGame) return { fair: null, edge: null, verdict: null, singlesEdge: null, sameGame };
  const fair = found.reduce((p, x) => p * x.fair, 1);
  const edge = expectedValue(fair, odds);
  // Margins multiply with each pick, so a fair-sounding parlay costs more than one bet.
  const typical = 1 - (1 - TYPICAL_COST) ** prices.length;
  return {
    fair, edge, sameGame,
    verdict: edge > SUSPICIOUS ? "suspicious" : edge >= 0 ? "better" : edge >= -typical ? "typical" : "poor",
    singlesEdge: isParlay ? -mean(found.map((p) => p.margin)) : null,
  };
}
