import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, PUT, DELETE } from "@/app/api/sync/route";
import { isBet } from "./bets";
import { mapHistory, toLog } from "./data/live/history";
import { findInsights } from "./insights";
import { limitLevel, periodStart, staked } from "./limits";
import { parlayResult, settleBets, type GameResult } from "./results";
import { deriveKeys, newCode, open, parseCode, seal } from "./sync-crypto";
import { mergeDocs, readDoc, stampAuto, type SyncDoc } from "./sync-doc";
import type { Bet, BetLeg } from "./types";

vi.mock("next/cache", () => ({ unstable_cache: <T,>(f: T) => f }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const bet = (over: Partial<Bet> = {}): Bet => ({ id: "1", league: "nfl", event: "BAL @ CIN", market: "Moneyline", selection: "CIN", book: "", odds: -110, stake: 10, result: "pending", placedAt: "2026-12-30T12:00:00.000Z", ...over });
const leg = (over: Partial<BetLeg> = {}): BetLeg => ({ league: "nfl", event: "BAL @ CIN", market: "Moneyline", selection: "CIN", result: "pending", ...over });

describe("parlays", () => {
  const NOW = Date.parse("2027-01-02T15:00:00Z");
  const nfl: GameResult = { startsAt: "2027-01-01T01:15:00Z", home: "Cincinnati Bengals", away: "Baltimore Ravens", homeScore: 27, awayScore: 24, players: {} };
  const load = async (league: string, day: string) => (league === "nfl" && day === "2026-12-31" ? [nfl] : []);
  const parlay = (...legs: BetLeg[]) => bet({ market: "Parlay", selection: "p", legs });
  it("wins only when every pick does, and one loss ends it", async () => {
    expect((await settleBets([parlay(leg(), leg({ market: "Total", selection: "Over 50.5" }))], NOW, load))[0]).toMatchObject({ result: "won", settledBy: "app", legs: [{ result: "won" }, { result: "won" }] });
    expect((await settleBets([parlay(leg({ selection: "BAL" }), leg({ league: "nba", event: "BOS @ NYK", selection: "BOS" }))], NOW, load))[0]).toMatchObject({ result: "lost", legs: [{ result: "lost" }, { result: "pending" }] });
  });
  it("records finished picks while waiting, once", async () => {
    const [half] = await settleBets([parlay(leg(), leg({ league: "nba", event: "BOS @ NYK", selection: "BOS" }))], NOW, load);
    expect(half).toMatchObject({ result: "pending", legs: [{ result: "won" }, { result: "pending" }] });
    expect(half.settledAt).toBeUndefined();
    expect(await settleBets([half], NOW, load)).toEqual([]);
  });
  it("leaves pushes to the person, since they change the payout", () => {
    expect(parlayResult([leg({ result: "won" }), leg({ result: "push" })])).toBe("pending");
  });
  it("rejects malformed picks from storage", () => {
    expect(isBet(parlay(leg()))).toBe(true);
    expect(isBet({ ...parlay(leg()), legs: [{ selection: "x" }] })).toBe(false);
  });
});

describe("spending limit", () => {
  const now = new Date(2026, 11, 30, 15); // a Wednesday
  it("starts weeks on Monday and months on the 1st", () => {
    expect(periodStart("week", now)).toEqual(new Date(2026, 11, 28));
    expect(periodStart("week", new Date(2027, 0, 3, 23))).toEqual(new Date(2026, 11, 28));
    expect(periodStart("month", now)).toEqual(new Date(2026, 11, 1));
  });
  it("counts stakes whatever the result, but not sample or older bets", () => {
    const at = (d: Date) => d.toISOString();
    const bets = [bet({ stake: 10, placedAt: at(now) }), bet({ id: "2", stake: 15.5, result: "won", placedAt: at(new Date(2026, 11, 28, 1)) }), bet({ id: "3", stake: 99, placedAt: at(new Date(2026, 11, 27, 23)) }), bet({ id: "4", stake: 50, fromSampleData: true, placedAt: at(now) })];
    expect(staked(bets, "week", now)).toBe(25.5);
    expect(staked(bets, "month", now)).toBe(124.5);
    expect([limitLevel(79, 100), limitLevel(80, 100), limitLevel(100, 100), limitLevel(100.01, 100)]).toEqual(["ok", "near", "near", "over"]);
  });
});

describe("insights", () => {
  const many = (n: number, over: Partial<Bet>) => Array.from({ length: n }, (_, i) => bet({ id: `${over.market}${over.result}${i}`, ...over }));
  it("finds what's losing and says when luck could explain it", () => {
    const bets = [...many(12, { market: "Parlay", result: "lost", odds: 300 }), ...many(3, { market: "Spread", result: "won" }), ...many(2, { market: "Spread", result: "lost" })];
    const { losing, winning } = findInsights(bets);
    expect(losing[0]).toMatchObject({ kind: "Bet type", label: "Parlay", profit: -120, notable: true });
    expect(winning[0]).toMatchObject({ label: "Spread", settled: 5, notable: false });
  });
  it("stays quiet with too few bets or nothing to compare", () => {
    expect(findInsights(many(4, { result: "lost" }))).toEqual({ losing: [], winning: [] });
    expect(findInsights(many(20, { result: "lost" }))).toEqual({ losing: [], winning: [] });
  });
});

describe("player history", () => {
  const event = (startsAt: string, stats: object, over: object = {}) => ({
    status: { finalized: true, startsAt }, players: { P: { teamID: "SAS" } },
    teams: { home: { teamID: "MEM", names: { long: "Memphis Grizzlies" } }, away: { teamID: "SAS", names: { long: "San Antonio Spurs" } } }, results: { game: { P: stats } }, odds: {}, ...over,
  });
  it("orders games, skips ones the player missed, and adds up combined stats", () => {
    const games = mapHistory("nba", "P", [event("2026-12-20T01:00:00Z", { points: 12, rebounds: 4 }), event("2026-12-26T01:00:00Z", { points: 0, rebounds: 7 }), event("2026-12-24T01:00:00Z", { points: 0, rebounds: 0 }), event("2026-12-27T01:00:00Z", { points: 9 }, { status: { finalized: false, startsAt: "2026-12-27T01:00:00Z" } }), null]);
    expect(toLog(games, "points")).toEqual([{ date: "2026-12-25", opponent: "MEM", isHome: false, value: 0 }, { date: "2026-12-19", opponent: "MEM", isHome: false, value: 12 }]);
    expect(toLog(games, "points+rebounds").map((g) => g.value)).toEqual([7, 16]);
    expect(toLog(games, "assists")).toEqual([]);
  });
  it("prefers the market's own graded score", () => {
    const graded = event("2026-12-20T01:00:00Z", { points: 12 }, { odds: { a: { playerID: "P", statID: "points", periodID: "game", betTypeID: "ou", score: 13 }, b: { playerID: "X", statID: "points", periodID: "game", betTypeID: "ou", score: 40 } } });
    expect(toLog(mapHistory("nba", "P", [graded]), "points")[0].value).toBe(13);
  });
});

describe("sync", () => {
  const doc = (over: Partial<SyncDoc> = {}): SyncDoc => ({ bets: [], deleted: {}, limit: null, follows: null, record: null, friends: null, books: null, ...over });
  const at = (n: number) => `2026-12-30T0${n}:00:00.000Z`;
  it("keeps the latest change, the same way round on both devices", () => {
    const a = doc({ bets: [bet({ stake: 10, updatedAt: at(1) }), bet({ id: "2" })], limit: { amount: 50, period: "week", updatedAt: at(1) } });
    const b = doc({ bets: [bet({ stake: 20, updatedAt: at(2) }), bet({ id: "3" })], limit: { amount: 0, period: "week", updatedAt: at(3) } });
    const merged = mergeDocs(a, b);
    expect(merged).toEqual(mergeDocs(b, a));
    expect(merged.bets.map((x) => x.id).sort()).toEqual(["1", "2", "3"]);
    expect(merged.bets.find((x) => x.id === "1")!.stake).toBe(20);
    expect(merged.limit!.amount).toBe(0);
    expect(mergeDocs(merged, a)).toEqual(merged);
  });
  it("doesn't bring deleted bets back, unless they changed later", () => {
    const deleted = doc({ deleted: { "1": at(3) } });
    expect(mergeDocs(doc({ bets: [bet({ updatedAt: at(2) })] }), deleted).bets).toEqual([]);
    expect(mergeDocs(doc({ bets: [bet({ updatedAt: at(4) })] }), deleted)).toMatchObject({ bets: [{ id: "1" }], deleted: {} });
  });
  it("never lets an automatic result undo what the person did on another device", () => {
    const before = bet({ updatedAt: at(1) });
    const auto = { ...before, result: "won" as const, updatedAt: stampAuto(before) };
    expect(mergeDocs(doc({ bets: [auto] }), doc({ bets: [before] })).bets[0].result).toBe("won");
    expect(mergeDocs(doc({ bets: [auto] }), doc({ bets: [bet({ result: "lost", updatedAt: at(2) })] })).bets[0].result).toBe("lost");
    expect(mergeDocs(doc({ bets: [auto] }), doc({ deleted: { "1": at(2) } })).bets).toEqual([]);
  });
  it("keeps the latest list of teams", () => {
    const list = (n: number, ...abbrs: string[]) => ({ teams: abbrs.map((abbr) => ({ league: "nfl" as const, abbr })), updatedAt: at(n) });
    const [a, b] = [doc({ follows: list(1, "CIN", "BAL") }), doc({ follows: list(2, "CIN") })];
    expect(mergeDocs(a, b).follows).toEqual(b.follows);
    expect(mergeDocs(b, a).follows).toEqual(b.follows);
    expect(mergeDocs(a, doc()).follows).toEqual(a.follows);
    expect(readDoc({ follows: { teams: [{ league: "zzz", abbr: "X" }], updatedAt: at(1) } }).follows).toBeNull();
  });
  it("ignores junk", () => {
    expect(readDoc({ bets: [{ id: 1 }, bet()], deleted: { a: 5, b: "nope", c: at(1) }, limit: { amount: -1 } })).toEqual({ bets: [bet()], deleted: { c: at(1) }, limit: null, follows: null, record: null, friends: null, books: null });
    expect(readDoc("x")).toEqual(doc());
  });
  it("locks data so only the same code opens it", async () => {
    const code = newCode();
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(parseCode(` ${code.toLowerCase().replaceAll("-", " ")} `)).toBe(code);
    expect(parseCode("ABC")).toBeNull();
    const [mine, other] = [await deriveKeys(code), await deriveKeys(newCode())];
    expect(mine.id).toMatch(/^[0-9a-f]{64}$/);
    const sealed = await seal(doc({ bets: [bet()] }), mine.key);
    expect(atob(sealed)).not.toContain("CIN");
    expect(await open(sealed, mine.key)).toEqual(doc({ bets: [bet()] }));
    await expect(open(sealed, other.key)).rejects.toThrow();
  });
  it("stores copies, refuses stale writes and checks input", async () => {
    const id = "a".repeat(64);
    const call = (method: string, body?: unknown, who = id) => new Request("http://x/api/sync", { method, headers: { "x-sync-id": who }, body: body ? JSON.stringify(body) : undefined });
    expect((await GET(call("GET"))).status).toBe(404);
    vi.stubEnv("KV_REST_API_URL", "http://redis");
    vi.stubEnv("KV_REST_API_TOKEN", "t");
    const db = new Map<string, string>();
    let count = 0;
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      const [cmd, ...a] = JSON.parse(String(init.body));
      const run = () => {
        if (cmd === "INCR") return ++count;
        if (cmd === "GETEX") return db.get(a[0]) ?? null;
        if (cmd === "DEL") return Number(db.delete(a[0]));
        if (cmd === "EVAL") { const v = db.has(a[2]) ? JSON.parse(db.get(a[2])!).version : 0; if (v !== a[3]) return 0; db.set(a[2], a[4]); }
        return 1;
      };
      return Response.json({ result: run() });
    });
    expect(await (await GET(call("GET"))).json()).toEqual({ version: 0, data: null });
    expect((await PUT(call("PUT", { version: 0, data: "QUJD" }))).status).toBe(200);
    expect(await (await GET(call("GET"))).json()).toEqual({ version: 1, data: "QUJD" });
    expect((await PUT(call("PUT", { version: 0, data: "QUJD" }))).status).toBe(409);
    for (const bad of [{ version: -1, data: "QUJD" }, { version: 1, data: "<x>" }, { version: 1 }, null]) expect((await PUT(call("PUT", bad ?? undefined))).status).toBe(400);
    expect((await PUT(call("PUT", { version: 1, data: "A".repeat(700_004) }))).status).toBe(413);
    expect((await GET(call("GET", undefined, "short"))).status).toBe(400);
    await DELETE(call("DELETE"));
    expect(await (await GET(call("GET"))).json()).toEqual({ version: 0, data: null });
    count = 100;
    expect((await GET(call("GET"))).status).toBe(429);
  });
});
