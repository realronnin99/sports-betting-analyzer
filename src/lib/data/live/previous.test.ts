import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { GameDetail } from "../../types";
import { forgetFailures } from "./rest";
import { forgetPrevious, pack, unpack, withPrevious } from "./previous";

const team = (abbr: string) => ({ id: abbr, league: "nfl" as const, name: abbr, abbr });
const game = (home: number): GameDetail => ({
  game: { id: "nfl_1", league: "nfl", startsAt: "2027-01-02T01:00:00Z", home: team("KC"), away: team("BUF") }, homeLog: [], awayLog: [],
  odds: [{ bookId: "fanduel", bookName: "FanDuel", moneyline: { home, away: 130 }, total: { line: 47.5, over: -105, under: -115 } }],
});
const before = (day: string) => async () => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const store = new Map<string, string>();
let calls: string[][] = [];

beforeEach(() => {
  vi.stubEnv("KV_REST_API_URL", "http://kv.test");
  vi.stubEnv("KV_REST_API_TOKEN", "t");
  store.clear();
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (_: string, init: RequestInit) => {
    const [verb, k, v] = JSON.parse(String(init.body)) as string[];
    calls.push([verb, k]);
    if (verb === "GET") return Response.json({ result: store.get(k) ?? null });
    if (store.has(k)) return Response.json({ result: null });
    store.set(k, v);
    return Response.json({ result: "OK" });
  }));
});
afterEach(() => { forgetPrevious(); forgetFailures(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("shows the previous day's prices the next day, asking storage once", async () => {
  expect((await withPrevious("nfl", "2026-12-31", before("2026-12-31"), [game(-150)]))[0].previous).toBeUndefined();
  const next = await withPrevious("nfl", "2027-01-01", before("2027-01-01"), [game(-170)]);
  expect(next[0].previous).toEqual(game(-150).odds);
  await withPrevious("nfl", "2027-01-01", before("2027-01-01"), [game(-190)]);
  expect(calls).toHaveLength(4);
  // The day's first prices stay
  forgetPrevious();
  await withPrevious("nfl", "2027-01-01", before("2027-01-01"), [game(-190)]);
  expect((await withPrevious("nfl", "2027-01-02", before("2027-01-02"), [game(-200)]))[0].previous![0].moneyline!.home).toBe(-170);
});
it("skips a missed day instead of calling older prices yesterday's", async () => {
  await withPrevious("nfl", "2026-12-30", before("2026-12-30"), [game(-150)]);
  expect((await withPrevious("nfl", "2027-01-01", before("2027-01-01"), [game(-170)]))[0].previous).toBeUndefined();
});
it("still shows prices when storage is down, missing or damaged", async () => {
  store.set("prices:v1:nfl:2026-12-31", "{broken");
  expect(await withPrevious("nfl", "2027-01-01", before("2027-01-01"), [game(-170)])).toEqual([game(-170)]);
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
  expect(await withPrevious("nfl", "2027-01-05", before("2027-01-05"), [game(-170)])).toEqual([game(-170)]);
  vi.stubEnv("KV_REST_API_URL", "");
  expect(await withPrevious("nfl", "2027-01-06", before("2027-01-06"), [game(-170)])).toEqual([game(-170)]);
});
it("drops anything unusable from a saved copy", () => {
  expect(unpack(pack([game(-150)])).get("nfl_1")).toEqual(game(-150).odds);
  expect(unpack('{"a":[["fanduel",5,130],["unknown",-110,-110],7],"b":3}').get("a")).toEqual([{ bookId: "fanduel", bookName: "FanDuel" }]);
  expect(unpack("null").size).toBe(0);
});
