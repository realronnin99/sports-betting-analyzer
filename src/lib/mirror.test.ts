import { describe, expect, it } from "vitest";
import { habitEffects, mirrorBets, reflect } from "./mirror";
import type { Bet } from "./types";

let n = 0;
const bet = (over: Partial<Bet> = {}): Bet => ({ id: String(n++), league: "nfl", event: "BAL @ CIN", market: "Spread", selection: "CIN -3", book: "", odds: 100, stake: 10, result: "won", placedAt: "2026-12-01T00:00:00Z", ...over });
const parlay = () => bet({ market: "Parlay", odds: 500, stake: 10, result: "lost" });
const history = [bet(), bet(), bet({ result: "lost" }), bet({ stake: 50, result: "lost" }), parlay(), parlay(), parlay()];

describe("honest mirror", () => {
  it("leaves out open and sample bets", () => {
    expect(mirrorBets([bet(), bet({ result: "pending" }), bet({ fromSampleData: true })])).toHaveLength(1);
  });
  it("replays history without a habit", () => {
    expect(reflect(history, new Set(), false)).toEqual({ profit: -70, staked: 110, bets: 7 });
    expect(reflect(history, new Set(["parlays"]), false)).toEqual({ profit: -40, staked: 80, bets: 4 });
    expect(reflect(history, new Set(["parlays", "big"]), false)).toEqual({ profit: 10, staked: 30, bets: 3 });
  });
  it("spreads the same money evenly", () => {
    expect(reflect(history, new Set(["parlays"]), true)).toEqual({ profit: 0, staked: 80, bets: 4 });
    expect(reflect([parlay()], new Set(["parlays"]), true)).toEqual({ profit: 0, staked: 0, bets: 0 });
  });
  it("lists only habits with enough bets, costliest first", () => {
    expect(habitEffects(history)).toEqual([{ habit: "parlays", bets: 3, profit: -30 }]);
    expect(habitEffects([parlay(), parlay(), parlay()])).toEqual([]);
  });
});
