import { describe, expect, it, vi } from "vitest";
import { mapResults } from "./data/live/scores";
import { daysToCheck, gradeBet, isDayOver, isGame, settleBets, sportsDay, type GameResult } from "./results";
import type { Bet } from "./types";

vi.mock("next/cache", () => ({ unstable_cache: <T,>(f: T) => f }));

const game: GameResult = {
  startsAt: "2027-01-01T01:15:00Z", home: "Cincinnati Bengals", away: "Baltimore Ravens", homeScore: 27, awayScore: 24,
  players: { "Joe Burrow": { "Passing yards": 283, "Passing TDs": 2 }, "Ja'Marr Chase": { Receptions: 0 }, "Odell Beckham Jr.": { "Receiving yards": 40 } },
};
const grade = (market: Bet["market"], selection: string, league: Bet["league"] = "nfl", g = game) => gradeBet({ league, market, selection }, g);
const bet = (over: Partial<Bet> = {}): Bet => ({ id: "1", league: "nfl", event: "BAL @ CIN", market: "Moneyline", selection: "CIN", book: "", odds: -110, stake: 10, result: "pending", placedAt: "2026-12-30T01:00:00Z", ...over });
const NOW = Date.parse("2027-01-02T15:00:00Z");

describe("gradeBet", () => {
  it("grades game bets in both the app's and a slip's wording", () => {
    expect(grade("Moneyline", "CIN")).toBe("won");
    expect(grade("Moneyline", "BAL Ravens ML")).toBe("lost");
    expect(grade("Moneyline", "Ravens to win")).toBe("lost");
    expect(grade("Spread", "CIN −2.5")).toBe("won");
    expect(grade("Spread", "Cincinnati Bengals -3")).toBe("push");
    expect(grade("Spread", "BAL +3.5")).toBe("won");
    expect(grade("Spread", "BAL +2.5")).toBe("lost");
    expect(grade("Total", "Over 50.5")).toBe("won");
    expect(grade("Total", "Under 51")).toBe("push");
  });
  it("grades player props", () => {
    expect(grade("Player prop", "Joe Burrow over 277.5 passing yards")).toBe("won");
    expect(grade("Player prop", "Joe Burrow Under 277.5, Passing Yards O/U")).toBe("lost");
    expect(grade("Player prop", "Joe Burrow 300+, Passing Yards")).toBe("lost");
    expect(grade("Player prop", "Joe Burrow Over 1.5, Passing Touchdowns O/U")).toBe("won");
    expect(grade("Player prop", "Odell Beckham over 39.5 receiving yards")).toBe("won");
  });
  it("leaves anything doubtful to the person", () => {
    // Zero may mean the player didn't play
    expect(grade("Player prop", "JaMarr Chase under 5.5 receptions")).toBeNull();
    expect(grade("Player prop", "Tee Higgins over 50.5 receiving yards")).toBeNull();
    expect(grade("Player prop", "Joe Burrow, Anytime Touchdown Scorer")).toBeNull();
    expect(grade("Spread", "CIN -1.5 (1st Half Spread)")).toBeNull();
    expect(grade("Total", "Over 24.5 Team Total")).toBeNull();
    expect(grade("Total", "Over 24.5 first quarter")).toBeNull();
    expect(grade("Moneyline", "KC")).toBeNull();
    expect(grade("Parlay", "CIN")).toBeNull();
  });
  it("accepts a slip's own code for a school only beside a team it knows", () => {
    const g = { away: "UCLA Bruins", home: "Maryland Terrapins" };
    const is = (event: string, league: Bet["league"] = "ncaab") => isGame({ league, event }, g);
    expect(is("UCLA @ MARY")).toBe(true);
    for (const no of ["UCLA @ MICH", "UCLA @ MA", "UCLA @ Mary", "UCL @ MARY", "USC @ MARY", "UCLA"]) expect(is(no), no).toBe(false);
  });
  it("keeps similarly named schools apart", () => {
    const g = { ...game, home: "Georgia Bulldogs", away: "Georgia Tech Yellow Jackets" };
    expect(grade("Moneyline", "Georgia", "ncaaf", g)).toBe("won");
    expect(grade("Moneyline", "Georgia Tech", "ncaaf", g)).toBe("lost");
    expect(grade("Moneyline", "Tech", "ncaaf", g)).toBeNull();
  });
});

describe("settling", () => {
  it("waits until the morning after and keeps late games with their evening", () => {
    expect(sportsDay("2027-01-01T03:30:00Z")).toBe("2026-12-31");
    expect(isDayOver("2026-12-31", Date.parse("2027-01-01T10:59:00Z"))).toBe(false);
    expect(isDayOver("2026-12-31", Date.parse("2027-01-01T11:00:00Z"))).toBe(true);
  });
  it("asks only for the days it needs", () => {
    expect(daysToCheck(bet({ startsAt: game.startsAt }), NOW)).toEqual(["2026-12-31"]);
    expect(daysToCheck(bet(), NOW)).toEqual(["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
    for (const no of [{ result: "won" }, { fromSampleData: true }, { settledBy: "you" }, { league: "wnba" }, { league: "ncaab", market: "Player prop" }, { league: "mlb" }, { market: "Parlay" }] as Partial<Bet>[]) expect(daysToCheck(bet(no), NOW)).toEqual([]);
    expect(daysToCheck(bet({ placedAt: "2026-06-01T00:00:00Z" }), NOW)).toEqual([]);
  });
  it("settles the right game and marks who settled it", async () => {
    const load = vi.fn(async (_: string, day: string) => (day === "2026-12-31" ? [{ ...game, home: "New York Jets" }, game] : []));
    const [done] = await settleBets([bet({ event: "BAL Ravens @ CIN Bengals" })], NOW, load);
    expect(done).toMatchObject({ id: "1", result: "won", settledBy: "app" });
  });
  it("never skips past a day it couldn't read, or picks between two games", async () => {
    expect(await settleBets([bet()], NOW, async (_, day) => (day === "2026-12-30" ? null : day === "2026-12-31" ? [game] : []))).toEqual([]);
    expect(await settleBets([bet({ startsAt: game.startsAt })], NOW, async () => [game, game])).toEqual([]);
  });
});

it("maps finished games only, using each market's own score", () => {
  const event = {
    status: { finalized: true, startsAt: game.startsAt }, players: { JOE: { name: "Joe Burrow" } },
    teams: { home: { score: 27, names: { long: "Cincinnati Bengals" } }, away: { score: 24, names: { long: "Baltimore Ravens" } } },
    odds: {
      a: { playerID: "JOE", statID: "passing_yards", betTypeID: "ou", periodID: "game", sideID: "over", score: 283 },
      b: { playerID: "JOE", statID: "passing_yards", betTypeID: "ou", periodID: "1h", sideID: "over", score: 120 },
      c: { playerID: "JOE", statID: "rushing_yards", betTypeID: "ou", periodID: "game", sideID: "over" },
    },
  };
  expect(mapResults([event, { ...event, status: { ...event.status, finalized: false } }, null])).toEqual([{ ...game, players: { "Joe Burrow": { "Passing yards": 283 } } }]);
});
