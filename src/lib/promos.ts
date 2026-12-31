import { bookKey, isMine } from "./books";
import { gameMarket, type TwoWay } from "./market";
import { matchup } from "./matchup";
import { americanToDecimal, decimalToAmerican, expectedValue, impliedProbability, profitOnWin, removeVig } from "./odds";
import type { GameDetail, LeagueId } from "./types";

/** Adding 0 turns "minus zero" into zero. */
const cents = (x: number) => Math.round(x * 100) / 100 + 0;

export interface Hedge {
  /** What to bet on the other side. */
  stake: number;
  /** Overall result if the first bet wins, and if the other side does. */
  ifWin: number;
  ifLose: number;
}

/** Overall results of adding `stake` on the other side to a bet that makes `win` or `lose`. */
const withHedge = (win: number, lose: number, other: number, stake: number): Hedge => ({ stake, ifWin: cents(win - stake), ifLose: cents(lose + profitOnWin(other, stake)) });

/** The bet on the other side that makes both results the same, to within a cent or two. */
export const evenHedge = (win: number, lose: number, other: number): Hedge => withHedge(win, lose, other, cents((win - lose) / americanToDecimal(other)));

/** The smallest bet on the other side that wins back a losing `stake`, or null when that would leave nothing to win. */
export function coverHedge(win: number, stake: number, other: number): Hedge | null {
  const plan = withHedge(win, -stake, other, cents(stake / (americanToDecimal(other) - 1)));
  return plan.ifWin > 0 ? plan : null;
}

/** A bonus bet pays its winnings but not the bonus itself, and costs nothing when it loses. */
export function bonusPlan(bonus: number, odds: number, other: number) {
  const win = cents(profitOnWin(odds, bonus));
  const hedge = evenHedge(win, 0, other);
  const { a: chance } = removeVig(odds, other);
  return { win, hedge, kept: Math.min(hedge.ifWin, hedge.ifLose), chance, average: chance * win };
}

/** A profit boost of `percent` raises the winnings, not the stake. */
export const boostBy = (odds: number, percent: number): number => decimalToAmerican(1 + (americanToDecimal(odds) - 1) * (1 + percent / 100));

export type BoostVerdict = "good" | "even" | "poor";
/** Closer to fair than this is too small to call either way. */
const CLOSE = 0.005;

/** Judges boosted odds against the fair chance from both sides' usual odds. */
export function judgeBoost(odds: number, boosted: number, other: number) {
  const { a: fair } = removeVig(odds, other);
  const edge = expectedValue(fair, boosted);
  return { fair, needs: impliedProbability(boosted), edge, verdict: (edge > CLOSE ? "good" : edge < -CLOSE ? "poor" : "even") as BoostVerdict };
}

/** An upcoming game with every book's price on each team winning. */
export interface PromoGame {
  id: string;
  league: LeagueId;
  event: string;
  startsAt: string;
  pricesAt?: string;
  home: string;
  away: string;
  quotes: Pick<TwoWay, "bookName" | "a" | "b">[];
}

const HOUR = 3_600_000;
/** Older prices have probably moved. */
const MAX_AGE_HOURS = 26;
const DAYS_AHEAD = 4;

/** Games whose winner can be bet on both ways, soonest first. Fights are left out because a draw or no contest can void one bet's bonus. */
export function promoGames(games: GameDetail[], now: number): PromoGame[] {
  return games.flatMap(({ game, odds, pricesAt: checkedAt, more }): PromoGame[] => {
    // The oldest price decides whether they can be compared.
    const pricesAt = checkedAt && more && more.at < checkedAt ? more.at : checkedAt;
    const wait = Date.parse(game.startsAt) - now;
    if (game.league === "mma" || wait <= 0 || wait > DAYS_AHEAD * 24 * HOUR || (pricesAt && now - Date.parse(pricesAt) > MAX_AGE_HOURS * HOUR)) return [];
    const quotes = gameMarket(odds, "moneyline").map(({ bookName, a, b }) => ({ bookName, a, b }));
    return new Set(quotes.map((q) => bookKey(q.bookName))).size < 2 ? [] : [{ id: game.id, league: game.league, event: matchup(game), startsAt: game.startsAt, pricesAt, home: game.home.abbr, away: game.away.abbr, quotes }];
  }).sort((x, y) => x.startsAt.localeCompare(y.startsAt));
}

export interface BonusIdea {
  game: PromoGame;
  team: string;
  book: string;
  odds: number;
  otherTeam: string;
  otherBook: string;
  other: number;
  /** Share of the bonus that's left either way. */
  share: number;
}

/** Longer odds keep a little more but need far more of someone's own money on the other side. */
export const MAX_IDEA_ODDS = 400;
/** Below this it isn't much of a use for a bonus. */
const MIN_SHARE = 0.4;
/** When the best prices on both teams add up to less than this, one is usually out of date or wrong. */
const MIN_TOTAL = 0.97;
const MAX_IDEAS = 6;

/** The upcoming games that turn the most of a bonus bet at `book` (or any book, when empty) into money kept. At most one per game. */
export function bonusIdeas(games: PromoGame[], book: string, mine: readonly string[]): BonusIdea[] {
  return games.flatMap((game): BonusIdea[] => {
    if ((["a", "b"] as const).reduce((sum, side) => sum + Math.min(...game.quotes.map((q) => impliedProbability(q[side]))), 0) < MIN_TOTAL) return [];
    const ideas = (["a", "b"] as const).flatMap((side) => {
      const against = side === "a" ? "b" : "a";
      return game.quotes.filter((q) => (book ? bookKey(q.bookName) === book : isMine(q.bookName, mine))).flatMap((q): BonusIdea[] => {
        const elsewhere = game.quotes.filter((o) => bookKey(o.bookName) !== bookKey(q.bookName));
        // Prefer sportsbooks they use, but still show the idea when they'd need another.
        const own = elsewhere.filter((o) => isMine(o.bookName, mine));
        const best = (own.length ? own : elsewhere).reduce<(typeof elsewhere)[number] | null>((x, y) => (!x || americanToDecimal(y[against]) > americanToDecimal(x[against]) ? y : x), null);
        if (!best || q[side] > MAX_IDEA_ODDS) return [];
        const [team, otherTeam] = side === "a" ? [game.home, game.away] : [game.away, game.home];
        return [{ game, team, book: q.bookName, odds: q[side], otherTeam, otherBook: best.bookName, other: best[against], share: bonusPlan(100, q[side], best[against]).kept / 100 }];
      });
    });
    return ideas.filter((i) => i.share >= MIN_SHARE).sort((x, y) => y.share - x.share).slice(0, 1);
  }).sort((x, y) => y.share - x.share || x.game.startsAt.localeCompare(y.game.startsAt)).slice(0, MAX_IDEAS);
}
