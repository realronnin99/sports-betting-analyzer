import { groupSummaries, summarize } from "./bets";
import { LEAGUES } from "./leagues";
import type { Bet } from "./types";

export interface Insight {
  kind: string;
  label: string;
  profit: number;
  staked: number;
  settled: number;
  /** False when luck alone could easily explain the result. */
  notable: boolean;
}

/** Below this many settled bets, a group says next to nothing. */
export const MIN_SETTLED = 5;

const priceBand = (odds: number) =>
  odds <= -200 ? "Heavy favorites (−200 or shorter)" : odds < 100 ? "Favorites (−199 to −101)" : odds < 300 ? "Underdogs (+100 to +299)" : "Long shots (+300 or longer)";

/** Groups that made or lost the most money, biggest first. */
export function findInsights(bets: Bet[]): { losing: Insight[]; winning: Insight[] } {
  const kinds: [string, (b: Bet) => string][] = [
    ["Bet type", (b) => b.market],
    ["League", (b) => LEAGUES[b.league].label],
    ["Odds", (b) => (b.market === "Parlay" ? "" : priceBand(b.odds === -100 ? 100 : b.odds))],
    ["Sportsbook", (b) => b.book],
  ];
  const all = kinds.flatMap(([kind, key]) => {
    const groups = groupSummaries(bets.filter((b) => key(b)), key);
    // With only one group, it just repeats the overall result.
    if (groups.length < 2) return [];
    return groups.flatMap((g): Insight[] => {
      const settled = g.won + g.lost + g.push;
      if (settled < MIN_SETTLED || g.profit === 0 || g.breakEven === null) return [];
      const notable = g.profit < 0 ? g.winRateRange.hi < g.breakEven : g.winRateRange.lo > g.breakEven;
      return [{ kind, label: g.key, profit: g.profit, staked: g.staked, settled, notable }];
    });
  });
  const by = (sign: number) => all.filter((i) => i.profit * sign > 0).sort((a, b) => (b.profit - a.profit) * sign).slice(0, 3);
  return { losing: by(-1), winning: by(1) };
}

export const settledCount = (bets: Bet[]) => { const s = summarize(bets); return s.won + s.lost + s.push; };
