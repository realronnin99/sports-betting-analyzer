import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameResult } from "../results";
import type { BookOdds, GameDetail } from "../types";
import { canKeepRecord, updateRecord } from "./pick-record";
import type { SportsDataProvider } from "./provider";

const HOUR = 3_600_000;
const NOW = Date.parse("2027-01-02T15:00:00Z");
const START = new Date(NOW + 5 * HOUR).toISOString();
const book = (n: number, home: number, away: number): BookOdds => ({ bookId: `b${n}`, bookName: `Book ${n}`, moneyline: { home, away } });
const game = (best: number): GameDetail => ({
  game: { id: "nfl_1", league: "nfl", startsAt: START, home: { id: "h", league: "nfl", name: "Cincinnati Bengals", abbr: "CIN" }, away: { id: "a", league: "nfl", name: "Baltimore Ravens", abbr: "BAL" } },
  odds: [book(1, -110, -110), book(2, -110, -110), book(3, -110, -110), book(4, best, -130)], homeLog: [], awayLog: [],
});
const final: GameResult = { startsAt: START, home: "Cincinnati Bengals", away: "Baltimore Ravens", homeScore: 27, awayScore: 24, players: {} };
const provider = (over: Partial<SportsDataProvider> = {}) => ({
  info: { name: "", isSimulated: false, hasProps: true },
  listGames: async (league) => { if (league === "nba") throw new Error("down"); return league === "nfl" ? [game(106)] : []; },
  results: async () => [final], ...over,
}) as SportsDataProvider;

describe("shared pick record", () => {
  const saved = new Map<string, string>();
  beforeEach(() => {
    saved.clear();
    vi.stubEnv("KV_REST_API_URL", "http://kv.test");
    vi.stubEnv("KV_REST_API_TOKEN", "t");
    vi.stubGlobal("fetch", vi.fn(async (_: string, init: { body: string }) => {
      const [name, , ...args] = JSON.parse(init.body) as string[];
      if (name === "HGETALL") return Response.json({ result: [...saved].flat() });
      if (name === "HSETNX" && saved.has(args[0])) return Response.json({ result: 0 });
      for (let i = 0; i < args.length; i += 2) saved.set(args[i], args[i + 1]);
      return Response.json({ result: 1 });
    }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("saves a pick once at its first price, then grades it", async () => {
    expect(await updateRecord(provider(), NOW)).toMatchObject([{ id: "nfl_1", odds: 106, result: "pending" }]);
    await updateRecord(provider({ listGames: async (l) => (l === "nfl" ? [game(109)] : []) }), NOW + HOUR);
    expect(JSON.parse(saved.get("nfl_1")!).odds).toBe(106);
    expect(await updateRecord(provider({ listGames: async () => [] }), NOW + 48 * HOUR)).toMatchObject([{ result: "won", settledBy: "app" }]);
    expect(JSON.parse(saved.get("nfl_1")!).result).toBe("won");
  });
  it("checks a pick's price once, just before its game", async () => {
    await updateRecord(provider(), NOW);
    const closingPrices = vi.fn(async () => [game(106)]);
    const later = NOW + 4 * HOUR;
    expect((await updateRecord(provider({ closingPrices: async () => null }), later))[0].close).toBeUndefined();
    expect((await updateRecord(provider({ closingPrices }), later))[0].close?.beat).toBe(true);
    await updateRecord(provider({ closingPrices }), later);
    expect(closingPrices.mock.calls).toEqual([["nfl", ["moneyline"]]]);
    // Grading keeps it
    expect(await updateRecord(provider(), NOW + 48 * HOUR)).toMatchObject([{ result: "won", close: { beat: true } }]);
  });
  it("keeps the pick when results or saved text can't be read", async () => {
    await updateRecord(provider(), NOW);
    saved.set("bad", "{oops");
    const record = await updateRecord(provider({ listGames: async () => [], results: async () => { throw new Error("down"); } }), NOW + 48 * HOUR);
    expect(record).toMatchObject([{ id: "nfl_1", result: "pending" }]);
  });
  it("is never kept for simulated prices or without a database", () => {
    expect(canKeepRecord(provider())).toBe(true);
    expect(canKeepRecord(provider({ info: { name: "", isSimulated: true, hasProps: true } }))).toBe(false);
    vi.stubEnv("KV_REST_API_URL", undefined);
    expect(canKeepRecord(provider())).toBe(false);
  });
});
