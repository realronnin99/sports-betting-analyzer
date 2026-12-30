import { describe, expect, it, vi } from "vitest";
import { currentPrice, leaguesNeeded, priceUpdate, summarizeClosing } from "./closing";
import { mapOdds } from "./data/live/odds-api";
import { loadUsage } from "./data/live/usage";
import type { Bet, BookOdds, GameDetail } from "./types";

vi.mock("next/cache", () => ({ unstable_cache: <T,>(f: T) => f }));

const NOW = Date.parse("2027-01-01T22:00:00Z");
const START = "2027-01-02T01:00:00Z";
const book = (bookName: string, ml: [number, number], line = -3, spread: [number, number] = [-110, -110]): BookOdds => ({
  bookId: bookName, bookName, moneyline: { home: ml[0], away: ml[1] }, spread: { homeLine: line, home: spread[0], away: spread[1] }, total: { line: 47.5, over: -105, under: -115 },
});
const detail = (over: Partial<GameDetail> = {}): GameDetail => ({
  game: { id: "nfl_1", league: "nfl", startsAt: START, home: { id: "h", league: "nfl", name: "Cincinnati Bengals", abbr: "CIN" }, away: { id: "a", league: "nfl", name: "Baltimore Ravens", abbr: "BAL" } },
  odds: [book("DraftKings", [-150, 130]), book("FanDuel", [-160, 140], -3, [-115, -105]), book("BetMGM", [-170, 145], -3.5)], homeLog: [], awayLog: [], pricesAt: "2027-01-01T21:00:00Z", ...over,
});
const bet = (over: Partial<Bet> = {}): Bet => ({ id: "1", league: "nfl", event: "BAL @ CIN", market: "Moneyline", selection: "CIN", book: "", odds: -140, stake: 10, result: "pending", placedAt: "2026-12-31T20:00:00Z", ...over });

describe("closing prices", () => {
  it("uses the bet's own book, or the middle price", () => {
    expect(currentPrice(bet({ book: "DraftKings Sportsbook" }), detail())).toBe(-150);
    expect(currentPrice(bet({ book: "Tailgate" }), detail())).toBe(-160);
    expect(currentPrice(bet({ market: "Total", selection: "Under 47.5" }), detail())).toBe(-115);
  });
  it("only compares the same line", () => {
    const spread = (selection: string) => currentPrice(bet({ market: "Spread", selection, book: "FanDuel" }), detail());
    expect(spread("CIN −3")).toBe(-115);
    expect(spread("BAL +3")).toBe(-105);
    expect(spread("BAL +4.5")).toBeNull();
    expect(currentPrice(bet({ market: "Total", selection: "Over 48.5" }), detail())).toBeNull();
  });
  it("adds a start time and price, then settles down", () => {
    const patch = priceUpdate(bet(), [detail()], NOW)!;
    expect(patch).toEqual({ startsAt: START, closingOdds: -160, closingBy: "app" });
    expect(priceUpdate(bet(patch), [detail()], NOW)).toBeNull();
    // Still available after the start, from prices seen before it
    expect(priceUpdate(bet({ startsAt: START, result: "won" }), [detail()], NOW + 12 * 3_600_000)?.closingOdds).toBe(-160);
  });
  it("never replaces a typed price, and skips early prices and doubtful games", () => {
    expect(priceUpdate(bet({ closingOdds: -145, startsAt: START }), [detail()], NOW)).toBeNull();
    expect(priceUpdate(bet(), [detail({ pricesAt: "2027-01-01T10:00:00Z" })], NOW)).toEqual({ startsAt: START });
    expect(priceUpdate(bet(), [detail(), detail()], NOW)).toBeNull();
    expect(priceUpdate(bet({ event: "KC @ CIN" }), [detail()], NOW)).toBeNull();
    expect(priceUpdate(bet({ fromSampleData: true }), [detail()], NOW)).toBeNull();
  });
  it("drops an outdated price when the line moves before the start", () => {
    const old = bet({ market: "Spread", selection: "CIN −2.5", startsAt: START, closingOdds: -110, closingBy: "app" });
    expect(priceUpdate(old, [detail()], NOW)).toMatchObject({ closingOdds: undefined, closingBy: undefined });
    expect(priceUpdate(old, [detail()], NOW + 6 * 3_600_000)).toBeNull();
  });
  it("only asks for leagues that need it", () => {
    expect(leaguesNeeded([bet(), bet({ league: "nba", market: "Parlay" }), bet({ league: "nhl", startsAt: "2027-01-05T01:00:00Z" }), bet({ league: "mlb", result: "won" })], NOW)).toEqual(["nfl"]);
  });
  it("summarizes how often the price was better", () => {
    expect(summarizeClosing([bet()], NOW)).toBeNull();
    expect(summarizeClosing([bet({ closingOdds: -160 }), bet({ closingOdds: -120 }), bet({ closingOdds: -140 })], NOW)).toMatchObject({ bets: 3, better: 1, worse: 1 });
    // Before the start it's only the latest price
    const found = bet({ closingOdds: -160, closingBy: "app", startsAt: START });
    expect(summarizeClosing([found], NOW)).toBeNull();
    expect(summarizeClosing([found], Date.parse(START))?.better).toBe(1);
  });
  it("leaves out prices from after a game began", () => {
    const quotes = (key: string, last_update: string) => ({ key, last_update, markets: [{ key: "h2h", outcomes: [{ name: "Cincinnati Bengals", price: -150 }, { name: "Baltimore Ravens", price: 130 }] }] });
    const raw = [{ id: "1", commence_time: START, home_team: "Cincinnati Bengals", away_team: "Baltimore Ravens", bookmakers: [quotes("fanduel", "2027-01-02T00:30:00Z"), quotes("draftkings", "2027-01-02T01:30:00Z")] }];
    const later = new Date("2027-01-02T03:00:00Z");
    expect(mapOdds("nfl", raw, later).games).toEqual([]);
    expect(mapOdds("nfl", raw, later, 30).games[0].odds.map((o) => o.bookName)).toEqual(["FanDuel"]);
  });
});

it("reads usage without passing on account details", async () => {
  vi.stubEnv("ODDS_API_KEY", "k1");
  vi.stubEnv("SPORTSGAMEODDS_API_KEY", "k2");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("the-odds-api")
    ? Response.json([], { headers: { "x-requests-used": "188", "x-requests-remaining": "312" } })
    : Response.json({ data: { email: "someone@example.com", rateLimits: { "per-month": { "current-entities": 640, "max-entities": 2500 } } } })));
  expect(await loadUsage()).toEqual([{ name: "Odds", used: 188, limit: 500 }, { name: "Player props and results", used: 640, limit: 2500 }]);
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
  expect((await loadUsage()).map((u) => u.used)).toEqual([null, null]);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
