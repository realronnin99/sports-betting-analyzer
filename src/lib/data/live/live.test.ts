import { afterEach, describe, expect, it, vi } from "vitest";
import { LEAGUE_IDS } from "../../types";
import { mapOdds } from "./odds-api";
import { liveProvider, refreshWindow } from "./provider";
import { shortName } from "./teams";

const NOW = new Date("2026-12-29T12:00:00Z");
const book = (key: string, markets: unknown[], last_update = "2026-12-29T11:00:00Z") => ({ key, title: key, last_update, markets });
const h2h = (h: number, a: number) => ({ key: "h2h", outcomes: [{ name: "Buffalo Bills", price: a }, { name: "Kansas City Chiefs", price: h }] });
const spreads = (hp: number, ap: number) => ({ key: "spreads", outcomes: [{ name: "Kansas City Chiefs", price: -110, point: hp }, { name: "Buffalo Bills", price: -110, point: ap }] });
const totals = { key: "totals", outcomes: [{ name: "Over", price: -105, point: 47.5 }, { name: "Under", price: -115, point: 47.5 }] };
const event = (over: object = {}) => ({
  id: "abc", commence_time: "2026-12-30T01:00:00Z", home_team: "Kansas City Chiefs", away_team: "Buffalo Bills",
  bookmakers: [book("fanduel", [h2h(-150, 130), spreads(-3, 3), totals]), book("bovada", [h2h(-140, 120)], "2026-12-29T11:59:00Z")], ...over,
});

describe("odds mapping", () => {
  it("maps sides, lines and update time, leaving out unlisted books", () => {
    const { games, updatedAt } = mapOdds("nfl", [event()], NOW);
    expect(games[0].game).toMatchObject({ id: "nfl_abc", home: { abbr: "KC" }, away: { abbr: "BUF" } });
    expect(games[0].odds).toEqual([{
      bookId: "fanduel", bookName: "FanDuel", moneyline: { home: -150, away: 130 },
      spread: { homeLine: -3, home: -110, away: -110 }, total: { line: 47.5, over: -105, under: -115 },
    }]);
    expect(updatedAt).toBe("2026-12-29T11:00:00Z");
  });
  it("drops started games, malformed events and mismatched markets", () => {
    expect(mapOdds("nfl", [event({ commence_time: "2026-12-29T11:00:00Z" }), { id: 1 }, null], NOW).games).toEqual([]);
    const odd = mapOdds("nfl", [event({ bookmakers: [book("betmgm", [h2h(-150, 0), spreads(-3, 3.5), totals])] })], NOW).games[0].odds[0];
    expect(odd.moneyline).toBeUndefined();
    expect(odd.spread).toBeUndefined();
    expect(odd.total).toBeDefined();
    expect(() => mapOdds("nfl", { message: "bad key" }, NOW)).toThrow();
  });
  it("shortens team names", () => {
    expect(shortName("mlb", "Chicago White Sox")).toBe("CWS");
    expect(shortName("nhl", "Toronto Maple Leafs")).toBe("TOR");
    expect(shortName("nfl", "New York Jets")).toBe("NYJ");
    expect(shortName("ncaaf", "Ohio State Buckeyes")).toBe("Ohio State");
    expect(shortName("ncaab", "Duke Blue Devils")).toBe("Duke");
    expect(shortName("nfl", "Mystery Team")).toBe("Mystery Team");
  });
});

describe("live provider", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  const future = event({ commence_time: new Date(Date.now() + 3_600_000).toISOString() });

  it("requests each league with a daily cache window", async () => {
    vi.stubEnv("ODDS_API_KEY", "test-key");
    const fetch = vi.fn(async (...args: [string, RequestInit]) => { void args; return Response.json([future]); });
    vi.stubGlobal("fetch", fetch);
    expect(await liveProvider.listGames()).toHaveLength(LEAGUE_IDS.length);
    expect(fetch).toHaveBeenCalledTimes(LEAGUE_IDS.length);
    expect(fetch.mock.calls[0][1]).toMatchObject({ cache: "force-cache", next: { revalidate: 86_400 } });
    fetch.mockClear();
    expect((await liveProvider.getGame("nfl_abc"))?.game.id).toBe("nfl_abc");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await liveProvider.getGame("zzz")).toBeNull();
  });
  it("reports a failed league, fails when all do, and never logs the key", async () => {
    vi.stubEnv("ODDS_API_KEY", "secret-key");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("nfl") ? new Response("{}", { status: 500 }) : Response.json([]))));
    expect(await liveProvider.status!()).toEqual({ updatedAt: null, failed: ["nfl"] });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { throw new TypeError(`failed ${url}`); }));
    const error = await liveProvider.listGames().catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect(JSON.stringify(log.mock.calls) + String(error)).not.toContain("secret-key");
  });
  it("fails clearly without a key", async () => {
    vi.stubEnv("ODDS_API_KEY", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(liveProvider.listGames("nfl")).rejects.toThrow("ODDS_API_KEY is not set");
  });
  it("starts a new window once a day at 15:00 UTC", () => {
    expect(refreshWindow(new Date("2026-12-29T15:00:00Z"))).toBe(refreshWindow(new Date("2026-12-30T14:59:59Z")));
    expect(refreshWindow(new Date("2026-12-29T14:59:59Z"))).not.toBe(refreshWindow(new Date("2026-12-29T15:00:00Z")));
  });
});
