import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { settleBets } from "../../results";
import type { Bet } from "../../types";
import { canAffordScores, mapScores } from "./college-scores";
import { forgetSaved } from "./once";
import { forgetFailures } from "./rest";
import { loadResults } from "./scores";

vi.mock("next/cache", () => ({ unstable_cache: <T,>(f: T) => f }));

const final = (away: string, a: string, home: string, h: string, commence_time = "2027-01-01T19:00:00Z") =>
  ({ id: home, commence_time, completed: true, home_team: home, away_team: away, scores: [{ name: home, score: h }, { name: away, score: a }] });
const scores = [
  final("Canisius Golden Griffins", "54", "Marist Red Foxes", "82"),
  final("Drake Bulldogs", "67", "Murray St Racers", "88", "2027-01-01T21:00:00Z"),
  final("UCLA Bruins", "70", "Maryland Terrapins", "61", "2027-01-02T23:00:00Z"),
];
const football = { startsAt: "2027-01-02T01:00:00Z", home: "Georgia Bulldogs", away: "BYU Cougars", homeScore: 31, awayScore: 20, players: {} };

describe("college basketball scores", () => {
  let left = 480;
  const paid = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("/scores?")).length;
  beforeEach(() => {
    left = 480;
    forgetSaved();
    forgetFailures();
    vi.useFakeTimers({ now: Date.parse("2027-01-02T19:00:00Z") });
    vi.stubEnv("ODDS_API_KEY", "secret-key");
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("/scores?") ? Response.json(scores) : Response.json([], { headers: { "x-requests-used": String(500 - left), "x-requests-remaining": String(left) } }))));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("reads finished games and skips anything doubtful", () => {
    const [good] = scores;
    expect(mapScores(scores)).toHaveLength(3);
    expect(mapScores([good])[0]).toEqual({ startsAt: "2027-01-01T19:00:00Z", home: "Marist Red Foxes", away: "Canisius Golden Griffins", homeScore: 82, awayScore: 54, players: {} });
    expect(mapScores([{ ...good, completed: false }, { ...good, scores: null }, { ...good, scores: [good.scores[0]] }, { ...good, scores: [good.scores[0], { name: "Canisius Golden Griffins", score: "" }] }, null])).toEqual([]);
    expect(mapScores({ message: "error" })).toEqual([]);
  });

  it("settles a scanned parlay with college basketball and football", async () => {
    const leg = (league: "ncaab" | "ncaaf", selection: string, event: string) => ({ league, market: "Moneyline" as const, selection, event, result: "pending" as const });
    const parlay: Bet = {
      id: "1", league: "ncaab", event: "3 games", market: "Parlay", selection: "3-leg parlay", book: "Tailgate", odds: -293, stake: 10, result: "pending", placedAt: "2026-12-28T17:00:00Z",
      legs: [leg("ncaab", "Murray State Racers", "Drake Bulldogs @ Murray State Racers"), leg("ncaab", "Marist Red Foxes", "Canisius Golden Griffins @ Marist Red Foxes"), leg("ncaaf", "Georgia Bulldogs", "BYU Cougars @ Georgia Bulldogs")],
    };
    const [done] = await settleBets([parlay], Date.now(), async (league, day) => (league === "ncaab" ? loadResults(league, day) : day === "2027-01-01" ? [football] : []));
    expect(done).toMatchObject({ result: "won", settledBy: "app" });
    expect(done.legs!.map((l) => l.result)).toEqual(["won", "won", "won"]);
    expect(paid()).toBe(1);
  });

  it("understands the short names on a DraftKings slip", async () => {
    vi.setSystemTime(Date.parse("2027-01-03T15:00:00Z"));
    for (const event of ["UCLA @ MARY", "UCLA @ Maryland"]) {
      const bet: Bet = { id: "1", league: "ncaab", event, market: "Moneyline", selection: "UCLA", book: "", odds: -229, stake: 5, result: "pending", placedAt: "2027-01-02T18:00:00Z" };
      expect((await settleBets([bet], Date.now(), loadResults))[0]?.result, event).toBe("won");
    }
  });

  it("pays once a day, and never for days it can't get", async () => {
    await Promise.all([loadResults("ncaab", "2027-01-01"), loadResults("ncaab", "2027-01-01")]);
    expect((await loadResults("ncaab", "2026-12-31"))).toEqual([]);
    expect((await loadResults("ncaab", "2027-01-02"))).toEqual([]); // not over yet
    expect((await loadResults("ncaab", "2026-12-28"))).toEqual([]); // too old
    expect(paid()).toBe(1);
  });

  it("waits when the credits are needed for prices", async () => {
    left = 430;
    await expect(loadResults("ncaab", "2027-01-01")).rejects.toThrow("paused");
    expect(paid()).toBe(0);
    expect(canAffordScores(436, new Date("2027-01-02T19:00:00Z"))).toBe(false);
    expect(canAffordScores(437, new Date("2027-01-02T19:00:00Z"))).toBe(true);
    expect(canAffordScores(15, new Date("2027-02-28T19:00:00Z"))).toBe(true);
  });

  it("never puts the key in an error", async () => {
    const usage = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { if (url.includes("/scores?")) throw new TypeError(`failed ${url}`); return usage(url); }));
    const error = await loadResults("ncaab", "2027-01-01").catch(String);
    expect(error).toContain("couldn't be reached");
    expect(error).not.toContain("secret-key");
  });
});
