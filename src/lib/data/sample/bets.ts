import { impliedProbability } from "../../odds";
import type { Bet, BetMarket } from "../../types";
import { BOOKS, TEAMS } from "./config";
import { seeded } from "./random";

const LEAGUES = ["nfl", "nba", "mlb", "nhl", "ncaaf", "ncaab"] as const;

/**
 * An invented betting history for demonstrating the tracker. Results are drawn
 * at slightly worse than break-even, like a typical bettor paying the margin.
 */
export function sampleBets(now: Date): Bet[] {
  const r = seeded("sample-bets-1");
  const markets: BetMarket[] = ["Moneyline", "Spread", "Total"];
  return Array.from({ length: 42 }, (_, i): Bet => {
    const league = LEAGUES[i % LEAGUES.length];
    const pair = r.int(0, 3) * 2;
    const [away, home] = [TEAMS[league][pair][0], TEAMS[league][pair + 1][0]];
    const market = r.pick(markets);
    const odds = market === "Moneyline" ? r.pick([-165, -140, -120, 105, 120, 145, 170]) : r.pick([-115, -110, -110, -105, 100]);
    const total = { nfl: 45.5, nba: 227.5, mlb: 8.5, nhl: 6.5, ncaaf: 54.5, ncaab: 146.5 }[league];
    const spread = league === "mlb" || league === "nhl" ? "+1.5" : r.pick(["−3.5", "+2.5", "+4.5"]);
    const selection = market === "Moneyline" ? home : market === "Spread" ? `${home} ${spread}` : `${r.pick(["Over", "Under"])} ${total}`;
    const pending = i >= 39;
    const placed = now.getTime() - (pending ? 0.2 : (40 - i) * 2.2) * 86_400_000;
    const closing = odds + r.pick([-10, -5, 0, 0, 5]);
    return {
      id: `sample-${i + 1}`,
      league,
      event: `${away} @ ${home}`,
      market,
      selection,
      book: r.pick(BOOKS).bookName,
      odds,
      stake: r.pick([10, 10, 20, 25]),
      result: pending ? "pending" : r.next() < impliedProbability(odds) * 0.97 ? "won" : "lost",
      placedAt: new Date(placed).toISOString(),
      settledAt: pending ? undefined : new Date(placed + 86_400_000).toISOString(),
      closingOdds: pending || Math.abs(closing) < 100 ? undefined : closing,
      fromSampleData: true,
    };
  });
}
