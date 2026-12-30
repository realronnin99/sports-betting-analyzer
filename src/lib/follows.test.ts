import { describe, expect, it } from "vitest";
import { proTeams } from "./data/live/teams";
import { isFollows, splitByFollowed, teamKey, toggleTeam } from "./follows";
import { teamColors } from "./team-colors";

describe("followed teams", () => {
  it("treats a school's football and basketball teams as one, but not pro teams that share a code", () => {
    expect(teamKey({ league: "ncaaf", abbr: "Arizona St" })).toBe(teamKey({ league: "ncaab", abbr: "Arizona State" }));
    expect(teamKey({ league: "nfl", abbr: "CIN" })).not.toBe(teamKey({ league: "mlb", abbr: "CIN" }));
  });
  it("turns a team on and off", () => {
    const on = toggleTeam([], { league: "ncaaf", abbr: "Michigan" });
    expect(on).toEqual([{ league: "ncaaf", abbr: "Michigan" }]);
    expect(toggleTeam(on, { league: "ncaab", abbr: "Michigan" })).toEqual([]);
  });
  it("puts followed teams first and keeps the order", () => {
    const items = ["BAL", "CIN", "KC", "BUF"].map((abbr) => ({ league: "nfl" as const, abbr }));
    const split = (...keys: string[]) => splitByFollowed(items, new Set(keys), (t) => [t]).map((l) => l.map((t) => t.abbr));
    expect(split("nfl KC", "nfl CIN")).toEqual([["CIN", "KC"], ["BAL", "BUF"]]);
    expect(split()).toEqual([[], ["BAL", "CIN", "KC", "BUF"]]);
  });
  it("lists every pro team with colors", () => {
    expect(proTeams().map((l) => l.teams.length)).toEqual([32, 30, 30, 32, 15]);
    for (const { league, teams } of proTeams()) for (const t of teams) expect(teamColors({ league, ...t })).not.toBeNull();
  });
  it("rejects junk", () => {
    for (const x of [null, {}, { teams: "x", updatedAt: "2026-12-30" }, { teams: [{ league: "nfl" }], updatedAt: "2026-12-30" }, { teams: [], updatedAt: "no" }]) expect(isFollows(x)).toBe(false);
  });
});
