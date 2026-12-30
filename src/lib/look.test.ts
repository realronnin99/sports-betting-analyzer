import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COLLEGE } from "./college-colors";
import { badgeText, barColors, contrast, inkFor } from "./color";
import { shortName } from "./data/live/teams";
import { teamColors } from "./team-colors";
import { THEMES } from "./themes";
import type { LeagueId } from "./types";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const source = readFileSync(new URL("./data/live/teams.ts", import.meta.url), "utf8");
const values = (block: string) => Object.fromEntries([...block.matchAll(/--color-([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
const base = values(css.slice(css.indexOf("@theme {"), css.indexOf("html[data-theme")));

describe("themes", () => {
  it.each(THEMES)("$name has readable text everywhere", ({ id, swatch }) => {
    const start = css.indexOf(`html[data-theme="${id}"]`);
    const c = id === "emerald" ? base : { ...base, ...values(css.slice(start, css.indexOf("}", start))) };
    expect([c.page, c.raised, c.accent]).toEqual([...swatch]);
    for (const [text, on] of [["ink", "raised"], ["muted", "raised"], ["muted", "page"], ["accent", "card"], ["accent", "accent-soft"], ["on-accent", "accent"], ["gain", "raised"], ["loss", "raised"], ["warn", "raised"]])
      expect(contrast(c[text], c[on]), `${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
  });
});

describe("team colors", () => {
  const known = (league: LeagueId, name: string) => teamColors({ league, name, abbr: shortName(league, name) });
  it("has two real colors and readable text for every pro team", () => {
    const lists = [...source.slice(0, source.indexOf("const LOOKUP")).matchAll(/^ {2}(\w+): "([^"]+)"/gm)];
    expect(lists).toHaveLength(5);
    for (const [, league, list] of lists) for (const team of list.split(",")) {
      const abbr = team.slice(team.lastIndexOf(" ") + 1);
      const colors = teamColors({ league: league as LeagueId, abbr, name: "" })!;
      expect(colors, `${league} ${abbr}`).toEqual([expect.stringMatching(/^#[0-9a-f]{6}$/), expect.stringMatching(/^#[0-9a-f]{6}$/)]);
      expect(contrast(colors[0], colors[1]), `${league} ${abbr} two colors differ`).toBeGreaterThan(1.05);
    }
  });
  it("keeps text readable on every college badge", () => {
    const lines = COLLEGE.trim().split("\n");
    expect(lines.length).toBeGreaterThan(360);
    for (const line of lines) {
      const c = teamColors({ league: "ncaab", abbr: "", name: line.split(/[|=]/)[0] })!;
      expect(c, line).not.toBeNull();
      expect(contrast(c[0], inkFor(c)), line).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("tells similar school names apart", () => {
    expect(known("ncaaf", "Michigan Wolverines")).toEqual(["#00274c", "#ffcb05"]);
    expect(known("ncaaf", "Michigan State Spartans")).toEqual(["#18453b", "#ffffff"]);
    expect(known("ncaaf", "Miami Hurricanes")).toEqual(["#f47321", "#005030"]);
    expect(known("ncaaf", "Miami (OH) RedHawks")![0]).toBe("#b61e2e");
    expect(known("ncaab", "Michigan Tech Huskies")).toBeNull();
    expect(known("ncaab", "Nowhere Bears")).toBeNull();
  });
  it("understands the spellings odds feeds use", () => {
    const names = "Hawai'i Rainbow Warriors,San José State Spartans,UMass Minutemen,UL Monroe Warhawks,Florida Int'l Golden Panthers,GW Revolutionaries,Loyola (Chi) Ramblers,CSU Northridge Matadors,Boston Univ. Terriers,Arizona St Sun Devils,Mt. St. Mary's Mountaineers,Fort Wayne Mastodons,SIU-Edwardsville Cougars,Tenn-Martin Skyhawks,UT Rio Grande Valley Vaqueros,N Colorado Bears,SE Missouri St Redhawks,Central Connecticut St Blue Devils,Texas A&M-Commerce Lions,St. Thomas (MN) Tommies,Albany Great Danes,St. Francis (PA) Red Flash,Miss Valley St Delta Devils,Prairie View Panthers,The Citadel Bulldogs,Army Knights,UT-Arlington Mavericks,Long Island University Sharks,Queens University Royals,Cal Baptist Lancers,Sam Houston St Bearkats,St. John's Red Storm,Saint Mary's Gaels,Ole Miss Rebels,NC State Wolfpack,UConn Huskies,USC Trojans,Texas A&M Aggies,Southern Mississippi Golden Eagles,UNLV Rebels,IUPUI Jaguars,Grand Canyon Antelopes,Omaha Mavericks";
    expect(names.split(",").filter((n) => !known("ncaab", n))).toEqual([]);
  });
  it("keeps the two sides of a bar visible and different", () => {
    const at = (abbr: string) => teamColors({ league: "nfl", abbr, name: "" });
    for (const [a, h] of [["KC", "SF"], ["DAL", "NE"], ["PIT", "LV"], ["GB", "NYJ"], ["CHI", "HOU"]]) {
      const [x, y] = barColors(at(a), at(h));
      expect(x).not.toBe(y);
      for (const c of [x, y]) expect(contrast(c, "#111916"), `${a} ${h}`).toBeGreaterThanOrEqual(1.7);
    }
  });
  it("uses main colors on the bar when they can be told apart", () => {
    const at = (abbr: string) => teamColors({ league: "nfl", abbr, name: "" });
    const [bills, chiefs] = barColors(at("BUF"), at("KC"));
    expect(chiefs).toBe("#e31837");
    expect(parseInt(bills.slice(5), 16)).toBeGreaterThan(parseInt(bills.slice(1, 3), 16) + 80);
  });
  it("shortens college names", () => {
    expect([badgeText("KC"), badgeText("Michigan State"), badgeText("Duke"), badgeText("Alabama")]).toEqual(["KC", "MS", "DUKE", "ALA"]);
  });
});
