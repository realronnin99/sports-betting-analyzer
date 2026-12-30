import { describe, expect, it } from "vitest";
import { betCard, resultsCard, wrap } from "./share-card";
import type { Bet } from "./types";

const NOW = new Date("2026-12-30T18:00:00Z");
const bet = (over: Partial<Bet> = {}): Bet => ({ id: "1", league: "nfl", event: "BAL @ CIN", market: "Spread", selection: "CIN −3", book: "FanDuel", odds: -110, stake: 37.17, result: "won", placedAt: "2026-12-28T18:00:00Z", settledAt: "2026-12-29T18:00:00Z", ...over });

describe("share cards", () => {
  it("leaves amounts out unless asked", () => {
    expect(JSON.stringify([betCard(bet(), false), resultsCard([bet()], "month", false, NOW)])).not.toContain("$");
    expect(betCard(bet(), true).note).toBe("+$33.79 on $37.17");
    expect(betCard(bet({ result: "pending" }), true)).toMatchObject({ note: "$37.17 bet", big: { text: "Open" } });
  });
  it("counts only real, settled bets from the period", () => {
    const old = bet({ id: "2", result: "lost", settledAt: "2026-11-05T18:00:00Z" });
    const bets = [bet(), old, bet({ id: "3", result: "pending" }), bet({ id: "4", fromSampleData: true })];
    expect(resultsCard(bets, "month", false, NOW)?.title).toBe("1-0 record");
    expect(resultsCard(bets, "all", false, NOW)?.title).toBe("1-1 record");
    expect(resultsCard([old], "month", false, NOW)).toBeNull();
    expect(betCard(bet({ fromSampleData: true }), false).isSample).toBe(true);
  });
  it("wraps and shortens long text", () => {
    const measure = (t: string) => t.length;
    expect(wrap("one two three", 7, 3, measure)).toEqual(["one two", "three"]);
    expect(wrap("one two three four", 7, 2, measure)).toEqual(["one two", "three…"]);
    expect(wrap("unbelievable", 5, 1, measure)).toEqual(["unbe…"]);
  });
});
