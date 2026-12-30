import { expect, it } from "vitest";
import type { Bet } from "./types";
import { describeWins } from "./wins";

const bet = (result: Bet["result"], odds = 100): Bet => ({ id: result, league: "nfl", event: "A @ B", market: "Moneyline", selection: "KC", book: "X", odds, stake: 20, result, placedAt: "2026-12-30T00:00:00Z" });

it("names a single win and its profit", () => {
  expect(describeWins([bet("won"), bet("lost")])).toEqual({ title: "KC won", amount: "+$20.00" });
});
it("adds several wins together", () => {
  expect(describeWins([bet("won"), bet("won", 150)])).toEqual({ title: "2 bets won", amount: "+$50.00" });
});
it("says nothing about losses and pushes", () => {
  expect(describeWins([bet("lost"), bet("push"), bet("pending")])).toBeNull();
});
