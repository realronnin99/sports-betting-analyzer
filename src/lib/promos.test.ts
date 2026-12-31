import { describe, expect, it } from "vitest";
import { americanToDecimal } from "./odds";
import { bonusIdeas, bonusPlan, boostBy, coverHedge, evenHedge, judgeBoost, promoGames } from "./promos";
import type { GameDetail, LeagueId } from "./types";

const now = Date.parse("2026-12-31T15:00:00Z");
const detail = (id: string, prices: Record<string, [away: number, home: number]>, over: { startsAt?: string; pricesAt?: string; league?: LeagueId } = {}): GameDetail => {
  const league = over.league ?? "nba";
  const team = (abbr: string) => ({ id: abbr, league, name: abbr, abbr });
  return { game: { id, league, startsAt: over.startsAt ?? "2026-12-31T23:00:00Z", home: team(`${id}H`), away: team(`${id}A`) }, pricesAt: over.pricesAt ?? "2026-12-31T12:00:00Z", odds: Object.entries(prices).map(([bookName, [away, home]]) => ({ bookId: bookName, bookName, moneyline: { home, away } })), homeLog: [], awayLog: [] };
};

describe("promos", () => {
  it("works out a bonus bet with the other side covered", () => {
    const plan = bonusPlan(50, 200, -220);
    expect(plan.win).toBe(100);
    expect(plan.hedge).toEqual({ stake: 68.75, ifWin: 31.25, ifLose: 31.25 });
    expect(plan.chance).toBeCloseTo(0.3265, 3);
    expect(plan.average).toBeCloseTo(32.65, 1);
  });
  it("always leaves something from a bonus bet, the same either way", () => {
    for (const odds of [-400, -110, 100, 150, 400, 1200]) for (const other of [-1500, -500, -180, -110, 120, 300]) {
      const { hedge, kept } = bonusPlan(37.5, odds, other);
      expect(kept).toBeGreaterThan(0);
      expect(Math.abs(hedge.ifWin - hedge.ifLose)).toBeLessThan(0.05);
    }
  });
  it("evens out or covers a normal bet", () => {
    // $20 at +300, now -150 on the other side.
    expect(evenHedge(60, -20, -150)).toEqual({ stake: 48, ifWin: 12, ifLose: 12 });
    expect(coverHedge(60, 20, -150)).toEqual({ stake: 30, ifWin: 30, ifLose: 0 });
    // Nothing would be left to win.
    expect(coverHedge(10, 11, -120)).toBeNull();
    expect(evenHedge(10, -11, -110).ifWin).toBeLessThan(0);
  });
  it("applies a profit boost to the winnings only", () => {
    expect([boostBy(200, 50), boostBy(-110, 25), boostBy(-200, 100)]).toEqual([300, 114, 100]);
  });
  it("judges a boost against the fair chance, not the usual odds", () => {
    expect(judgeBoost(150, 200, -180)).toMatchObject({ verdict: "good" });
    expect(judgeBoost(150, 200, -180).fair).toBeCloseTo(0.3836, 3);
    // Better than usual, but still short of fair.
    expect(judgeBoost(300, 310, -500)).toMatchObject({ verdict: "poor" });
    expect(judgeBoost(-110, 100, -110)).toMatchObject({ verdict: "even" });
  });
  it("only uses games ahead with recent prices at two books or more", () => {
    const two: Record<string, [number, number]> = { FanDuel: [200, -240], DraftKings: [190, -220] };
    const ids = promoGames([
      detail("later", two, { startsAt: "2027-01-01T23:00:00Z" }), detail("ok", two), detail("one", { FanDuel: [200, -240] }),
      detail("begun", two, { startsAt: "2026-12-31T14:00:00Z" }), detail("far", two, { startsAt: "2027-01-09T23:00:00Z" }), detail("old", two, { pricesAt: "2026-12-29T12:00:00Z" }), detail("fight", two, { league: "mma" }),
    ], now).map((g) => g.id);
    expect(ids).toEqual(["ok", "later"]);
  });
  it("suggests the games that keep the most, at the right sportsbooks", () => {
    const games = promoGames([
      detail("x", { FanDuel: [200, -240], DraftKings: [190, -220], BetMGM: [240, -215] }),
      detail("y", { FanDuel: [110, -130], DraftKings: [105, -125] }),
      detail("long", { FanDuel: [900, -1600], DraftKings: [850, -1400] }),
      detail("typo", { FanDuel: [300, -400], DraftKings: [200, 150] }),
    ], now);
    const ideas = bonusIdeas(games, "fanduel", []);
    expect(ideas.map((i) => i.game.id)).toEqual(["x", "y"]);
    expect(ideas[0]).toMatchObject({ team: "xA", book: "FanDuel", odds: 200, otherTeam: "xH", otherBook: "BetMGM", other: -215 });
    expect(bonusIdeas(games, "fanduel", ["fanduel", "draftkings"])[0]).toMatchObject({ otherBook: "DraftKings", other: -220 });
    expect(bonusIdeas(games, "", [])[0]).toMatchObject({ book: "BetMGM", odds: 240, otherBook: "DraftKings" });
    expect(bonusIdeas(games, "caesars", [])).toEqual([]);
    for (const i of bonusIdeas(games, "", [])) expect(i.share).toBeCloseTo((americanToDecimal(i.odds) - 1) * (1 - 1 / americanToDecimal(i.other)), 2);
  });
});
