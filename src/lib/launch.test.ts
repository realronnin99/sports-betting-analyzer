import { describe, expect, it } from "vitest";
import { isOverdue, isRepeat } from "./bets";
import { chance } from "./format";
import type { Bet } from "./types";

const bet = (x: Partial<Bet> = {}): Bet => ({ id: "a", league: "nba", event: "BOS @ NYK", market: "Spread", selection: "NYK −3", book: "FanDuel", odds: -110, stake: 20, result: "pending", placedAt: "2026-12-20T00:00:00Z", ...x });
const at = (iso: string) => Date.parse(iso);

describe("launch safeguards", () => {
  it("never shows an estimate as certain", () => {
    expect([1, 0.996, 0.99, 0.5, 0.01, 0.004, 0].map(chance)).toEqual([">99%", ">99%", "99%", "50%", "1%", "<1%", "<1%"]);
  });
  it("spots the same bet entered twice, but not a similar one", () => {
    expect(isRepeat(bet({ id: "b" }), bet())).toBe(true);
    expect(isRepeat(bet(), bet())).toBe(false);
    for (const x of [{ stake: 25 }, { odds: -105 }, { book: "" }, { selection: "BOS +3" }]) expect(isRepeat(bet({ id: "b" }), bet(x))).toBe(false);
    const again = bet({ id: "b", placedAt: "2026-12-30T00:00:00Z" });
    expect(isRepeat(again, bet({ result: "won" }))).toBe(true);
    expect(isRepeat(again, bet({ result: "won", placedAt: "2026-12-10T00:00:00Z" }))).toBe(false);
    expect(isRepeat(again, bet({ placedAt: "2026-12-10T00:00:00Z" }))).toBe(true);
    const leg = (selection: string) => ({ league: "nba" as const, event: "", market: "Moneyline" as const, selection, result: "pending" as const });
    expect(isRepeat(bet({ id: "b", legs: [leg("BOS"), leg("LAL")] }), bet({ legs: [leg("BOS"), leg("DEN")] }))).toBe(false);
  });
  it("points out bets whose game should be long over, such as postponed ones", () => {
    const started = bet({ startsAt: "2026-12-21T00:00:00Z" });
    expect(isOverdue(started, at("2026-12-22T12:00:00Z"))).toBe(false);
    expect(isOverdue(started, at("2026-12-23T12:00:00Z"))).toBe(true);
    expect(isOverdue({ ...started, result: "won" }, at("2026-12-25T00:00:00Z"))).toBe(false);
    expect(isOverdue(bet(), at("2026-12-27T00:00:00Z"))).toBe(false);
    expect(isOverdue(bet(), at("2026-12-30T00:00:00Z"))).toBe(true);
  });
});
