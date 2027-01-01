import { describe, expect, it } from "vitest";
import { proTeams, shortName } from "./data/live/teams";
import { isFollows, splitByFollowed, teamKey, toggleTeam } from "./follows";
import { SCHOOLS } from "./schools";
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
  it("lists every Division I school once, and matches each to its games", () => {
    expect(SCHOOLS).toHaveLength(365);
    expect(new Set(SCHOOLS.map((s) => teamKey({ league: "ncaaf", abbr: s.name }))).size).toBe(365);
    for (const { name } of SCHOOLS) expect(teamColors({ league: "ncaaf", abbr: name, name }), name).not.toBeNull();
    // The one change for the 2026-27 season
    expect(SCHOOLS.some((s) => s.name === "West Florida")).toBe(true);
    expect(SCHOOLS.some((s) => s.name === "Saint Francis")).toBe(false);
    const popular = SCHOOLS.filter((s) => s.isPopular).map((s) => s.name);
    expect(popular).toHaveLength(66);
    expect(popular).toEqual(expect.arrayContaining(["Penn State", "Ohio State", "Michigan", "USC", "Miami"]));
    for (const [listed, full] of [["Penn State", "Penn State Nittany Lions"], ["USC", "USC Trojans"], ["Miami", "Miami Hurricanes"], ["Miami (OH)", "Miami (OH) RedHawks"], ["Texas A&M", "Texas A&M Aggies"], ["Pitt", "Pittsburgh Panthers"], ["St. John's", "St. John's Red Storm"], ["UConn", "Connecticut Huskies"], ["West Florida", "West Florida Argonauts"]]) {
      expect(teamKey({ league: "ncaab", abbr: shortName("ncaab", full) }), full).toBe(teamKey({ league: "ncaaf", abbr: listed }));
    }
  });
  it("rejects junk", () => {
    for (const x of [null, {}, { teams: "x", updatedAt: "2026-12-30" }, { teams: [{ league: "nfl" }], updatedAt: "2026-12-30" }, { teams: [], updatedAt: "no" }]) expect(isFollows(x)).toBe(false);
  });
});
