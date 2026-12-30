import { describe, expect, it } from "vitest";
import { defaultWeek, firstWeek, parseWeek, shiftWeek, weekLabel, weekParam, weekRecap } from "./recap";
import type { Bet } from "./types";

const NOW = new Date(2026, 11, 30, 12); // a Wednesday
const at = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour).toISOString();
const bet = (over: Partial<Bet> = {}): Bet => ({ id: "1", league: "nfl", event: "BAL @ CIN", market: "Spread", selection: "CIN −3", book: "", odds: 100, stake: 10, result: "won", placedAt: at(12, 26), ...over });
const last = new Date(2026, 11, 21);

describe("weekly recap", () => {
  it("counts a Sunday game in its own week, though the result comes on Monday", () => {
    const sunday = bet({ startsAt: at(12, 27, 23), settledAt: at(12, 28, 9), settledBy: "app" });
    expect(weekRecap([sunday], last, +NOW).summary.won).toBe(1);
    expect(weekRecap([sunday], last, +NOW).days[6]).toMatchObject({ bets: 1, profit: 10 });
    expect(weekRecap([sunday], shiftWeek(last, 1), +NOW).settled).toEqual([]);
    const { startsAt, ...unknown } = sunday;
    expect(startsAt && weekRecap([unknown], last, +NOW).settled).toHaveLength(1);
  });
  it("finds the biggest win and loss, bet types and money placed", () => {
    const r = weekRecap([bet({ settledAt: at(12, 26) }), bet({ id: "2", odds: 300, settledAt: at(12, 25), market: "Total" }), bet({ id: "3", result: "lost", stake: 25, settledAt: at(12, 24) }), bet({ id: "4", result: "pending" }), bet({ id: "5", stake: 999, fromSampleData: true, settledAt: at(12, 24) })], last, +NOW);
    expect(r).toMatchObject({ summary: { won: 2, lost: 1, profit: 15 }, bestBet: { id: "2" }, worstBet: { id: "3" }, placed: { bets: 4, stake: 55 } });
    expect(r.markets.map((m) => m.key)).toEqual(["Total", "Spread"]);
    expect(r.days.reduce((a, d) => a + d.profit, 0)).toBe(15);
  });
  it("has no biggest loss when nothing lost", () => {
    expect(weekRecap([bet({ settledAt: at(12, 26) }), bet({ id: "2", result: "push", settledAt: at(12, 26) })], last, +NOW)).toMatchObject({ bestBet: { id: "1" }, worstBet: null });
  });
  it("opens on this week once it has a result", () => {
    expect(defaultWeek([bet()], NOW)).toEqual(last);
    expect(defaultWeek([bet({ settledAt: at(12, 29) })], NOW)).toEqual(shiftWeek(last, 1));
  });
  it("reads weeks from links and rejects the future", () => {
    expect(parseWeek(weekParam(last), NOW)).toEqual(last);
    expect(parseWeek("2026-12-24", NOW)).toEqual(last);
    for (const t of [null, "", "2027-02-01", "x"]) expect(parseWeek(t, NOW)).toBeNull();
    expect(weekLabel(last)).toBe("Dec 21 – Dec 27, 2026");
    expect(weekLabel(shiftWeek(last, 1))).toBe("Dec 28, 2026 – Jan 3, 2027");
    expect(firstWeek([bet({ placedAt: at(12, 9) })])).toEqual(new Date(2026, 11, 7));
    expect(firstWeek([])).toBeNull();
  });
});
