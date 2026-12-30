import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { proTeam } from "./data/live/teams";
import { badgeText, inkOn, luminance, teamColor } from "./team-colors";
import { THEMES } from "./themes";
import type { LeagueId } from "./types";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const source = readFileSync(new URL("./data/live/teams.ts", import.meta.url), "utf8");
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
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

describe("team badges", () => {
  it("has a readable color for every pro team", () => {
    const lists = [...source.slice(0, source.indexOf("const LOOKUP")).matchAll(/^ {2}(\w+): "([^"]+)"/gm)];
    expect(lists).toHaveLength(4);
    for (const [, league, list] of lists) for (const team of list.split(",")) {
      const abbr = team.slice(team.lastIndexOf(" ") + 1);
      const color = teamColor(league as LeagueId, abbr)!;
      expect(color, `${league} ${abbr}`).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrast(color, inkOn(color)), `${league} ${abbr} text`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(color, base.card), `${league} ${abbr} on card`).toBeGreaterThanOrEqual(1.8);
      expect(proTeam(league as LeagueId, abbr)).toBe(abbr);
    }
  });
  it("shortens college names", () => {
    expect([badgeText("KC"), badgeText("Michigan State"), badgeText("Duke"), badgeText("Alabama")]).toEqual(["KC", "MS", "DUKE", "ALA"]);
  });
});
