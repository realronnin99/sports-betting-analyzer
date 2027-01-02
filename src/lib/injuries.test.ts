import { afterEach, describe, expect, it, vi } from "vitest";
import { concerns, injuryLabel, injuryOf, type Injury } from "./injuries";
import { nflWeek, parseInjuries } from "./data/live/injuries";
import { forgetFailures } from "./data/live/rest";
import { forgetSaved } from "./data/live/once";
import type { Game } from "./types";

vi.mock("next/cache", () => ({ unstable_cache: (task: unknown) => task }));
const { loadInjuries } = await import("./data/live/injuries");

const HEAD = "season,season_type,game_type,team,week,gsis_id,position,full_name,first_name,last_name,report_primary_injury,report_secondary_injury,report_status,practice_primary_injury,practice_secondary_injury,practice_status";
const row = (team: string, week: number, position: string, name: string, injury: string, status: string, practiceInjury: string, practice: string) => `2026,REG,REG,${team},${week},00-1,${position},${name},x,y,${injury},,${status},${practiceInjury},,${practice}`;
const CSV = [
  HEAD,
  row("CIN", 15, "QB", "Joe Burrow", "Toe", "Out", "Toe", "Did Not Participate In Practice"),
  row("BAL", 16, "S", "Kyle Hamilton", "Groin", "Out", "Groin", "Did Not Participate In Practice"),
  row("CIN", 17, "QB", "Joe Burrow", "", "", "Ribs", "Full Participation in Practice"),
  row("CIN", 17, "LB", '"Al Davis-Gaither, Jr."', "", "", "Not injury related - resting player", "Did Not Participate In Practice"),
  row("LA", 17, "WR", "Puka Nacua", "Knee", "Questionable", "Knee", "Limited Participation in Practice"),
].join("\r\n");
const team = (abbr: string) => ({ id: abbr, league: "nfl" as const, name: abbr, abbr });
const game = (startsAt: string, home = "CIN", away = "BAL"): Game => ({ id: "nfl_1", league: "nfl", startsAt, home: team(home), away: team(away) });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); forgetFailures(); forgetSaved(); });

describe("injury reports", () => {
  it("numbers weeks the way the file does", () => {
    const at = (day: string) => nflWeek(day);
    expect(at("2026-08-20T00:00:00Z")).toBeNull();
    expect(at("2026-09-10T00:20:00Z")).toEqual({ season: 2026, week: 1 });
    // Monday night in the East is already Tuesday in UTC.
    expect(at("2026-09-15T00:15:00Z")).toEqual({ season: 2026, week: 1 });
    expect(at("2027-01-01T01:16:00Z")).toEqual({ season: 2026, week: 17 });
    // Real dates from the 2025 season, which the file numbers 1, 18, 19, 21 and 22.
    expect(["2025-09-05T00:20:00Z", "2026-01-04T18:00:00Z", "2026-01-10T21:30:00Z", "2026-01-25T20:00:00Z", "2026-02-08T23:30:00Z"].map((d) => at(d))).toEqual([1, 18, 19, 21, 22].map((week) => ({ season: 2025, week })));
  });
  it("reads the file, keeping the two latest weeks", () => {
    const rows = parseInjuries(CSV);
    expect(rows.map((r) => [r.week, r.team, r.player])).toEqual([[16, "BAL", "Kyle Hamilton"], [17, "CIN", "Joe Burrow"], [17, "CIN", "Al Davis-Gaither, Jr."], [17, "LAR", "Puka Nacua"]]);
    expect(rows[2]).toMatchObject({ reason: "Rest", status: null, practice: "missed" });
    expect(rows[3]).toMatchObject({ reason: "Knee", status: "Questionable", practice: "limited" });
    expect(() => parseInjuries("<html>")).toThrow();
  });
  it("never shows last week's report for this week's game", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(CSV, { headers: { "last-modified": "Wed, 30 Dec 2026 17:01:15 GMT" } })));
    const report = await loadInjuries(game("2027-01-01T01:16:00Z"));
    expect(report?.updatedAt).toBe("2026-12-30T17:01:15.000Z");
    expect(Object.keys(report!.teams)).toEqual(["CIN"]);
    expect(injuryOf(report, "CIN", "Joe Burrow")).toMatchObject({ reason: "Ribs", practice: "full" });
    expect(injuryOf(report, "BAL", "Kyle Hamilton")).toBeNull();
    expect(injuryOf(report, undefined, "Joe Burrow")).toBeNull();
    expect((await loadInjuries(game("2026-12-31T01:16:00Z", "LAR")))?.teams.LAR).toHaveLength(1);
  });
  it("skips other leagues, waits for a new season's file and reports failures", async () => {
    const fetch = vi.fn(async () => new Response("", { status: 404 }));
    forgetSaved();
    vi.stubGlobal("fetch", fetch);
    expect(await loadInjuries({ ...game("2027-01-01T01:16:00Z"), league: "nba" })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(await loadInjuries(game("2027-01-01T01:16:00Z"))).toEqual({ teams: {}, updatedAt: null });
    forgetSaved();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    await expect(loadInjuries(game("2027-01-01T01:16:00Z"))).rejects.toThrow();
  });
  it("lists the most doubtful first and leaves out those who practiced fully", () => {
    const one = (player: string, position: string, status: Injury["status"], practice: Injury["practice"]): Injury => ({ team: "CIN", player, position, reason: "", status, practice });
    const list = concerns([one("F", "QB", null, "full"), one("L", "WR", null, "limited"), one("M", "LB", null, "missed"), one("Q", "LB", "Questionable", "full"), one("OL", "T", "Out", "missed"), one("OQ", "QB", "Out", "missed")]);
    expect(list.map((i) => i.player)).toEqual(["OQ", "OL", "Q", "M", "L"]);
    expect(list.map(injuryLabel)).toEqual(["Out", "Out", "Questionable", "Missed practice", "Limited practice"]);
  });
});
