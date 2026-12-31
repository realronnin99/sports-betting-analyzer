import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lockPick, readLock, readName, type ProvenRecord } from "./proven";
import type { PickPrice } from "./slip-check";

const store = vi.hoisted(() => new Map<string, string>());
vi.mock("./data/redis", () => ({
  hasStorage: () => true,
  command: async (c: string, ...a: (string | number)[]) => {
    if (c === "GETEX") return store.get(String(a[0])) ?? null;
    if (c === "DEL") return store.delete(String(a[0]));
    const old = store.get(String(a[2]));
    if ((old ? JSON.parse(old).version : 0) !== a[3]) return 0;
    store.set(String(a[2]), String(a[4]));
    return 1;
  },
}));

const now = Date.parse("2026-12-30T12:00:00Z");
const team = (name: string, abbr: string) => ({ id: abbr, league: "nfl" as const, name, abbr });
const startsAt = "2026-12-30T18:00:00Z";
const detail = { game: { id: "g", league: "nfl" as const, startsAt, home: team("Cincinnati Bengals", "CIN"), away: team("Baltimore Ravens", "BAL") }, odds: [{ bookId: "a", bookName: "A", moneyline: { home: -130, away: 110 } }], homeLog: [], awayLog: [] };
vi.mock("./data/index", () => ({
  getProvider: () => ({
    info: { name: "x", isSimulated: false, hasProps: true },
    listGames: async () => [detail], listProps: async () => [],
    results: async (league: string, day: string) => (league === "nfl" && day === "2026-12-30" ? [{ startsAt, home: "Cincinnati Bengals", away: "Baltimore Ravens", homeScore: 20, awayScore: 24, players: {} }] : []),
  }),
}));
const { addProven, createProven, loadProven, removeProven } = await import("./data/proven");

const price: PickPrice = { found: true, gameId: "g", event: "BAL @ CIN", startsAt, fair: 0.45, books: 1, margin: 0.04, quotes: [{ book: "A", odds: 110 }] };
const request = (over = {}) => ({ id: "b1", odds: 110, pick: { league: "nfl" as const, event: "BAL @ CIN", market: "Moneyline" as const, selection: "BAL" }, ...over });
const empty: ProvenRecord = { name: "T", createdAt: startsAt, picks: [] };

describe("proven records", () => {
  beforeEach(() => { store.clear(); vi.useFakeTimers({ now }); });
  afterEach(() => { vi.useRealTimers(); });

  it("stamps the server's time and never keeps a stake", () => {
    expect(lockPick(empty, request(), price, now)).toMatchObject({ placedAt: "2026-12-30T12:00:00.000Z", startsAt, stake: 1, result: "pending" });
  });
  it("refuses started games, made-up odds and unlisted lines", () => {
    expect(lockPick(empty, request(), price, Date.parse(startsAt))).toMatch(/already started/);
    expect(lockPick(empty, request({ odds: 200 }), price, now)).toMatch(/better than any/);
    expect(lockPick(empty, request(), { found: false, why: "line", line: 6.5 }, now)).toMatch(/exact line.*6\.5/);
    expect(lockPick(empty, request(), { found: false, why: "price" }, now)).toMatch(/can't be checked/);
  });
  it("allows one pick per question, so nobody takes both sides", () => {
    const first = lockPick(empty, request(), price, now);
    if (typeof first === "string") throw new Error(first);
    const other = request({ id: "b2", odds: -130, pick: { ...request().pick, selection: "CIN" } });
    expect(lockPick({ ...empty, picks: [first] }, other, price, now)).toMatch(/already locked/);
  });
  it("locks once, grades from the score, and shows no owner details", async () => {
    const { id, key } = await createProven("T", now);
    expect(await addProven(id, "wrong", request(), now)).toMatchObject({ status: 403 });
    expect(await addProven(id, key, request(), now)).toMatchObject({ pick: { id: "b1", event: "BAL @ CIN" } });
    // Sending the same bet again with better odds changes nothing.
    expect(await addProven(id, key, request({ odds: 105 }), now)).toMatchObject({ pick: { odds: 110 } });
    const later = Date.parse("2026-12-31T16:00:00Z");
    vi.setSystemTime(later);
    const record = await loadProven(id, later);
    expect(record?.picks).toMatchObject([{ result: "won", stake: 1 }]);
    expect(Object.keys(record!).sort()).toEqual(["createdAt", "name", "picks"]);
    expect([...store.values()].join()).not.toContain(key);
    expect(JSON.parse(JSON.parse([...store.values()][0]).data).picks[0].result).toBe("won");
    expect(await addProven(id, key, request({ id: "late" }), later)).toMatchObject({ status: 422 });
  });
  it("can be deleted only by its owner", async () => {
    const { id, key } = await createProven("T", now);
    expect(await removeProven(id, "wrong")).toMatchObject({ status: 403 });
    expect(await removeProven(id, key)).toBeNull();
    expect(await loadProven(id, now)).toBeNull();
    expect(await addProven(id, key, request(), now)).toMatchObject({ status: 404 });
  });
  it("cleans names and refuses junk", () => {
    expect(readName("  Big\n Tay ")).toBe("Big Tay");
    for (const x of ["", " ", 5, "x".repeat(25)]) expect(readName(x)).toBeNull();
    expect(readLock({ id: "b1", odds: 110, ...request().pick })).toEqual(request());
    for (const x of [null, {}, { id: "b1", odds: 50, ...request().pick }, { odds: 110, ...request().pick }]) expect(readLock(x)).toBeNull();
  });
});
