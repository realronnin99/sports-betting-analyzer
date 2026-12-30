import { afterEach, describe, expect, it, vi } from "vitest";
import { LEAGUE_IDS, type LeagueId } from "../../types";
import { mapProps, matchGame, statLabel } from "./props-api";
import { loadProps, propsWindow, toMarkets } from "./props";
import { mapOdds, mapSchedule, markPossible, unpricedGames } from "./odds-api";
import { canSpare, liveProvider } from "./provider";
import { forgetFailures, restAfterFailure } from "./rest";
import { checkTime, isCheckDay, priceWindow } from "./schedule";
import { shortName, teamsIn } from "./teams";
import { matchup } from "../../matchup";
import { pricePick } from "../../slip-check";
import { parseSlip } from "../../slip";
import { scanValue } from "../../value";

vi.mock("next/cache", () => ({ unstable_cache: <T,>(f: T) => f }));

const NOW = new Date("2026-12-29T12:00:00Z");
const book = (key: string, markets: unknown[], last_update = "2026-12-29T11:00:00Z") => ({ key, title: key, last_update, markets });
const h2h = (h: number, a: number) => ({ key: "h2h", outcomes: [{ name: "Buffalo Bills", price: a }, { name: "Kansas City Chiefs", price: h }] });
const spreads = (hp: number, ap: number) => ({ key: "spreads", outcomes: [{ name: "Kansas City Chiefs", price: -110, point: hp }, { name: "Buffalo Bills", price: -110, point: ap }] });
const totals = { key: "totals", outcomes: [{ name: "Over", price: -105, point: 47.5 }, { name: "Under", price: -115, point: 47.5 }] };
const event = (over: object = {}) => ({
  id: "abc", commence_time: "2026-12-30T01:00:00Z", home_team: "Kansas City Chiefs", away_team: "Buffalo Bills",
  bookmakers: [book("fanduel", [h2h(-150, 130), spreads(-3, 3), totals]), book("bovada", [h2h(-140, 120)], "2026-12-29T11:59:00Z")], ...over,
});

afterEach(forgetFailures);

it("leaves a source alone for a minute after it fails", async () => {
  vi.useFakeTimers();
  const task = vi.fn(async () => { throw new Error("down"); });
  await expect(restAfterFailure("x", task)).rejects.toThrow("down");
  await expect(restAfterFailure("x", task)).rejects.toThrow("down");
  expect(task).toHaveBeenCalledTimes(1);
  expect(await restAfterFailure("y", async () => 1)).toBe(1);
  vi.advanceTimersByTime(61_000);
  expect(await restAfterFailure("x", async () => 2)).toBe(2);
  expect(await restAfterFailure("x", async () => 3)).toBe(3);
  vi.useRealTimers();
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
  it("lists scheduled games no book had priced, with the next check", () => {
    const at = (t: string) => Date.parse(t);
    const e = (id: string, commence_time: string) => ({ id, commence_time, home_team: "Phoenix Suns", away_team: "Philadelphia 76ers" });
    const schedule = mapSchedule([e("abc", "2026-12-30T01:00:00Z"), e("new", "2026-12-30T02:00:00Z"), e("early", "2026-12-29T20:00:00Z"), e("begun", "2026-12-29T11:00:00Z"), e("far", "2027-01-05T02:00:00Z"), { id: "x", commence_time: "soon" }, null]);
    const { games } = mapOdds("nfl", [event()], NOW);
    const found = unpricedGames("nfl", schedule, games, NOW.getTime(), at("2026-12-31T10:00:00Z"), at("2026-12-29T21:00:00Z"));
    expect(found.map((g) => [g.game.id, g.pricesDue])).toEqual([["nfl_new", "2026-12-29T21:00:00.000Z"], ["nfl_early", undefined]]);
    expect(() => mapSchedule(null)).toThrow();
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
    const paid = () => fetch.mock.calls.filter(([url]) => url.includes("/odds?"));
    expect(paid()).toHaveLength(LEAGUE_IDS.length);
    for (const [url, init] of fetch.mock.calls) expect(init).toMatchObject({ cache: "force-cache", next: { revalidate: url.includes("/odds?") ? 777_600 : "x-schedule-day" in (init.headers as object) ? 172_800 : 7_200 } });
    fetch.mockClear();
    expect((await liveProvider.getGame("nfl_abc"))?.game.id).toBe("nfl_abc");
    expect(paid()).toHaveLength(1);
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
  it("checks prices once a day, four hours before a typical start", () => {
    const at = (t: string) => Date.parse(t);
    const iso = (t: number) => new Date(t).toISOString();
    // One matinee and three evening games, in US Eastern evening hours
    const starts = ["2026-12-29T17:30:00Z", "2026-12-30T00:00:00Z", "2026-12-30T00:30:00Z", "2026-12-30T03:00:00Z", "2026-12-31T01:00:00Z"];
    expect(iso(checkTime("2026-12-29", starts))).toBe("2026-12-29T20:00:00.000Z");
    expect(iso(checkTime("2026-12-28", starts))).toBe("2026-12-28T15:00:00.000Z");
    expect(iso(checkTime("2026-12-29", ["2026-12-29T14:30:00Z"]))).toBe("2026-12-29T14:00:00.000Z");
    expect(priceWindow(at("2026-12-29T19:59:00Z"), starts)).toEqual({ day: "2026-12-28", next: at("2026-12-29T20:00:00Z") });
    expect(priceWindow(at("2026-12-29T20:00:00Z"), starts)).toEqual({ day: "2026-12-29", next: at("2026-12-30T21:00:00Z") });
    // Past midnight, and into the next morning, it's still the same check
    expect(priceWindow(at("2026-12-30T12:00:00Z"), starts).day).toBe("2026-12-29");
  });
  it("only spends credits the daily checks won't need", () => {
    const at = (d: string) => new Date(`${d}T23:00:00Z`);
    expect(canSpare(500, 1, at("2026-12-01"))).toBe(true);
    expect(canSpare(481, 1, at("2026-12-01"))).toBe(false);
    expect(canSpare(17, 1, at("2026-12-31"))).toBe(true);
    expect(canSpare(15, 1, at("2026-12-31"))).toBe(false);
  });
  it("never needs more than one paid check per league per day", () => {
    for (const hour of [15, 18, 24, 30, 33]) {
      const days = Array.from({ length: 10 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i, hour)).toISOString());
      const seen = Array.from({ length: 24 * 12 * 8 }, (_, i) => priceWindow(Date.UTC(2026, 10, 2) + i * 300_000, days).day);
      expect(seen.filter((d, i) => d !== seen[i - 1]).length).toBeLessThanOrEqual(9);
      expect([...seen].sort()).toEqual(seen);
    }
  });
  it("shows a game the books haven't priced, but never as a value pick or closing price", async () => {
    vi.stubEnv("ODDS_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url.includes("/events") ? [future, { ...future, id: "new" }] : [future])));
    expect((await liveProvider.listGames("nfl")).map((g) => [g.game.id, g.odds.length])).toEqual([["nfl_abc", 1], ["nfl_new", 0]]);
    expect((await liveProvider.getGame("nfl_new"))?.odds).toEqual([]);
    expect(await liveProvider.pregamePrices!("nfl")).toHaveLength(1);
    const now = Date.now();
    expect(scanValue(await liveProvider.listGames("nfl"), now)).toEqual(scanValue(await liveProvider.pregamePrices!("nfl"), now));
  });
  it("keeps showing a league's games when its prices fail, and reports the league", async () => {
    vi.stubEnv("ODDS_API_KEY", "test-key");
    forgetFailures();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("/events") ? Response.json([future]) : new Response("{}", { status: 500 }))));
    expect((await liveProvider.listGames("nfl")).map((g) => g.odds)).toEqual([[]]);
    await expect(liveProvider.pregamePrices!("nfl")).rejects.toThrow("500");
    expect((await liveProvider.status!()).failed).toContain("nfl");
    forgetFailures();
  });
  it("shows games added after the morning's schedule", async () => {
    vi.stubEnv("ODDS_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: { headers: Record<string, string> }) => Response.json(init.headers["x-schedule-hour"] ? [future, { ...future, id: "late" }] : [future])));
    expect((await liveProvider.listGames("nfl")).map((g) => g.game.id)).toEqual(["nfl_abc", "nfl_late"]);
  });
  it("marks playoff pairings that depend on earlier results", () => {
    const { games } = mapOdds("nfl", [event(), event({ id: "b", home_team: "New York Jets", bookmakers: [book("fanduel", [{ key: "h2h", outcomes: [{ name: "Buffalo Bills", price: 100 }, { name: "New York Jets", price: -120 }] }])] })], NOW);
    expect(markPossible(games).map((g) => g.isPossible)).toEqual([true, true]);
    expect(markPossible(games.slice(1))[0].isPossible).toBeUndefined();
    // A doubleheader is the same two teams twice.
    expect(markPossible([games[1], games[1]]).some((g) => g.isPossible)).toBe(false);
  });
  it("checks a busy day's prices before its first wave of games", () => {
    const day = [...Array(10).fill("2026-12-29T17:00:00Z"), ...Array(30).fill("2026-12-30T00:00:00Z")];
    expect(new Date(checkTime("2026-12-29", day)).toISOString()).toBe("2026-12-29T16:00:00.000Z");
  });
  it("stays inside the free plan with fights listed all year and next season's games months ahead", () => {
    const checks = (league: LeagueId, starts: string[]) => {
      const seen = Array.from({ length: 24 * 31 }, (_, h) => priceWindow(Date.UTC(2026, 11, 1) + h * 3_600_000, starts, (d) => isCheckDay(league, d, starts)));
      expect(seen.map((w) => w.day)).toEqual(seen.map((w) => w.day).sort());
      expect(seen.every((w, h) => w.next > Date.UTC(2026, 11, 1) + h * 3_600_000)).toBe(true);
      return new Set(seen.map((w) => w.day)).size;
    };
    const fights = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i, 23)).toISOString());
    expect(checks("mma", fights)).toBeLessThanOrEqual(15);
    expect(checks("nfl", ["2027-03-01T18:00:00Z"])).toBeLessThanOrEqual(6);
    expect(isCheckDay("nba", "2026-12-31", ["2027-01-10T00:00:00Z"])).toBe(true);
    // Not known: check as usual
    expect(isCheckDay("nba", "2026-12-31", [])).toBe(true);
  });
  it("reads fights: surnames, one market, and no made-up home side", async () => {
    expect(["Sean Strickland", "Rafael dos Anjos", "Khalil Rountree Jr.", "Benoit Saint Denis", "Joshua Van", "Aoriqileng"].map((n) => shortName("mma", n))).toEqual(["Strickland", "dos Anjos", "Rountree", "Saint Denis", "Van", "Aoriqileng"]);
    vi.stubEnv("ODDS_API_KEY", "test-key");
    const bout = { id: "f1", commence_time: future.commence_time, home_team: "Sean Strickland", away_team: "Nassourdine Imavov", bookmakers: [book("fanduel", [{ key: "h2h", outcomes: [{ name: "Sean Strickland", price: 120 }, { name: "Nassourdine Imavov", price: -140 }] }])] };
    const twins = { ...bout, id: "f2", home_team: "Bruno Silva", away_team: "Antonio Silva" };
    const fetch = vi.fn(async (...[url]: [string, RequestInit]) => Response.json(url.includes("/events") ? [bout, twins] : [bout]));
    vi.stubGlobal("fetch", fetch);
    const games = await liveProvider.listGames("mma");
    expect(games.map((g) => matchup(g.game))).toEqual(["Imavov vs Strickland", "Antonio Silva vs Bruno Silva"]);
    expect(fetch.mock.calls.filter(([url]) => url.includes("/odds?")).map(([url]) => new URL(url).searchParams.get("markets"))).toEqual(["h2h"]);
    expect(await liveProvider.listProps({ league: "mma" })).toEqual([]);
    const price = (selection: string, event = "Imavov vs Strickland") => pricePick({ league: "mma", event, market: "Moneyline", selection }, games, [], Date.now());
    for (const said of ["Strickland", "Sean Strickland", "S. Strickland ML"]) expect(price(said)).toMatchObject({ found: true, gameId: "mma_f1" });
    expect(price("Silva", "Antonio Silva vs Bruno Silva").found).toBe(false);
  });
  it("knows WNBA teams, but not from words as common as Sky", () => {
    expect(shortName("wnba", "Las Vegas Aces")).toBe("LVA");
    expect(teamsIn("Indiana Fever @ New York Liberty")).toEqual(["wnba", "wnba"]);
    expect(teamsIn("Sky, Fire and Storm")).toEqual([]);
    expect(parseSlip("WNBA\nLas Vegas Aces -4.5 -110\nWager $10").league).toBe("wnba");
    expect(parseSlip("UFC 336\nJoshua Van vs Manel Kape\nJoshua Van -150\nMoneyline\nWager $10")).toMatchObject({ league: "mma", market: "Moneyline", selection: "Joshua Van" });
    expect(parseSlip("Joshua Van\n-150\nFight Winner\nUFC 336: Van vs. Kape\nWager: $10.00")).toMatchObject({ league: "mma", market: "Moneyline", selection: "Joshua Van", event: "Van vs. Kape" });
  });
  it("still loads prices when the schedule can't be read", async () => {
    vi.stubEnv("ODDS_API_KEY", "secret-key");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { if (url.includes("/events")) throw new TypeError(`failed ${url}`); return Response.json([future]); }));
    expect((await liveProvider.listGames("nfl"))[0].pricesAt).toBe("2026-12-29T11:00:00Z");
    expect(Date.parse(await liveProvider.nextPriceCheck!("nfl"))).toBeGreaterThan(Date.now());
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-key");
  });
});

describe("player props", () => {
  const side = (sideID: string, books: object, extra: object = {}) => ({ statID: "points", playerID: "JOSH_HART_1_NBA", periodID: "game", betTypeID: "ou", sideID, byBookmaker: books, ...extra });
  const quote = (odds: string, overUnder: string, extra: object = {}) => ({ odds, overUnder, available: true, ...extra });
  const nba = (over: object = {}) => ({
    eventID: "evt1", status: { startsAt: "2026-12-30T00:30:00.000Z" },
    teams: { home: { teamID: "NYK", names: { long: "New York Knicks" } }, away: { teamID: "BOS", names: { long: "Boston Celtics" } } },
    players: { JOSH_HART_1_NBA: { name: "Josh Hart", teamID: "NYK" } },
    odds: {
      a: side("over", { draftkings: quote("-115", "11.5"), fanduel: quote("+100", "12.5"), bovada: quote("-110", "11.5"), betmgm: quote("-110", "11.5", { available: false }), caesars: quote("-110", "11.5") }),
      b: side("under", { draftkings: quote("-105", "11.5"), fanduel: quote("-120", "12.5"), bovada: quote("-110", "11.5"), betmgm: quote("-110", "11.5"), caesars: quote("-110", "10.5") }),
      c: side("over", { draftkings: quote("-110", "5.5") }, { periodID: "1q" }),
      d: { statID: "points", betTypeID: "ml", periodID: "game", sideID: "home", byBookmaker: {} },
    }, ...over,
  });

  it("pairs both sides per book, leaving out closed, mismatched and unlisted ones", () => {
    const s = mapProps([nba(), null, { eventID: "bad" }, nba({ status: { cancelled: true, startsAt: "2026-12-30T00:30:00Z" } })], NOW);
    expect(s.events).toHaveLength(1);
    expect(s.props).toEqual([{ event: 0, playerId: "JOSH_HART_1_NBA", player: "Josh Hart", side: "home", stat: "points", quotes: [["draftkings", 11.5, -115, -105], ["fanduel", 12.5, 100, -120]] }]);
  });
  it("links props to the odds feed's game, and hides started ones", () => {
    const s = mapProps([nba({ players: {} })], NOW);
    const game = { id: "nba_x", league: "nba" as const, startsAt: "2026-12-30T00:40:00Z", home: { id: "h", league: "nba" as const, name: "New York Knicks", abbr: "NYK" }, away: { id: "a", league: "nba" as const, name: "Boston Celtics", abbr: "BOS" } };
    expect(matchGame(s.events[0], [{ ...game, startsAt: "2027-01-05T00:40:00Z" }])).toBeNull();
    const [p] = toMarkets("nba", s, [game], NOW);
    expect(p).toMatchObject({ id: "nba~evt1~JOSH_HART_1_NBA~points", game: { id: "nba_x" }, player: { name: "Josh Hart", team: undefined }, log: [] });
    expect(toMarkets("nba", s, [], NOW)[0].game.id).toBe("nba_evt1");
    expect(toMarkets("nba", s, [game], new Date("2026-12-30T01:00:00Z"))).toEqual([]);
  });
  it("keeps the cached copy under the host's limit", () => {
    const books = Object.fromEntries(["draftkings", "fanduel", "betmgm", "caesars", "espnbet", "fanatics", "betrivers"].map((b) => [b, quote("-110", "100.5")]));
    const odds: Record<string, object> = {};
    for (let i = 0; i < 12_000; i++) for (const s of ["over", "under"]) odds[`${i}${s}`] = side(s, books, { playerID: `PLAYER_NUMBER_${i}_NBA`, statID: i < 50 ? "zz_other" : "points" });
    const s = mapProps([nba({ odds })], NOW);
    expect(JSON.stringify(s).length).toBeLessThan(2_000_000);
    expect(s.props.length).toBeGreaterThan(5000);
    expect(s.props[0].stat).toBe("points");
  });
  it("labels statistics it has never seen", () => {
    expect(statLabel("receiving_receptions")).toBe("Receptions");
    expect(statLabel("batting_stolenBases")).toBe("Batting stolen bases");
    expect(statLabel("goals+assists")).toBe("Goals + assists");
  });
  it("sends the key only as a header, and turns props off without one", async () => {
    vi.stubEnv("SPORTSGAMEODDS_API_KEY", "");
    expect(liveProvider.info.hasProps).toBe(false);
    expect(await liveProvider.listProps({ league: "nba" })).toEqual([]);
    vi.stubEnv("SPORTSGAMEODDS_API_KEY", "secret-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const event = nba({ status: { startsAt: new Date(Date.now() + 3_600_000).toISOString() } });
    const fetch = vi.fn(async (...args: [string, RequestInit]) => { void args; return Response.json({ success: true, data: [event] }); });
    vi.stubGlobal("fetch", fetch);
    expect(liveProvider.info.hasProps).toBe(true);
    // The odds key is missing here, so this also covers props without game odds.
    vi.stubEnv("ODDS_API_KEY", "");
    const props = await liveProvider.listProps({ league: "nba" });
    expect(props).toHaveLength(1);
    expect(await liveProvider.getProp(props[0].id)).toMatchObject({ stat: "Points" });
    expect(fetch.mock.calls[0][0]).not.toContain("secret-key");
    expect(fetch.mock.calls[0][1].headers).toEqual({ "x-api-key": "secret-key" });
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("looks again only when nothing was downloaded", async () => {
    vi.stubEnv("SPORTSGAMEODDS_API_KEY", "k");
    const respond = (data: unknown[]) => { const f = vi.fn(async () => Response.json({ data })); vi.stubGlobal("fetch", f); return f; };
    const empty = respond([]);
    await loadProps("nfl");
    expect(empty).toHaveBeenCalledTimes(2);
    // Games without props were still paid for, so they aren't requested again.
    const paid = respond([nba({ odds: {} })]);
    await loadProps("nfl");
    expect(paid).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("retries a refused request once, more simply, and reports the reason without the key", async () => {
    vi.stubEnv("SPORTSGAMEODDS_API_KEY", " secret-key ");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const refuse = () => Response.json({ success: false, error: "Bad thing for secret-key" }, { status: 400 });
    const fetch = vi.fn(async (...args: [string, RequestInit]) => { void args; return refuse(); });
    vi.stubGlobal("fetch", fetch);
    await expect(loadProps("nba")).rejects.toThrow("SportsGameOdds answered 400 for nba: Bad thing for [key]");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(Object.keys(Object.fromEntries(new URL(fetch.mock.calls[1][0]).searchParams))).toEqual(["leagueID", "oddsAvailable", "limit"]);
    forgetFailures();
    fetch.mockClear();
    fetch.mockResolvedValueOnce(refuse()).mockResolvedValueOnce(Response.json({ data: [nba()] }));
    expect((await loadProps("nba")).props).toHaveLength(1);
    fetch.mockClear();
    fetch.mockResolvedValueOnce(new Response("", { status: 401 }));
    await expect(loadProps("nba")).rejects.toThrow("answered 401 for nba");
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("starts a new props day at 17:00 UTC", () => {
    expect(propsWindow(new Date("2026-12-29T16:59:59Z"))).not.toBe(propsWindow(new Date("2026-12-29T17:00:00Z")));
  });
});
