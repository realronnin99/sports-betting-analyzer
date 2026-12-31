import { describe, expect, it } from "vitest";
import { withMoreBooks } from "./more-books";
import type { GameDetail, GameLines, LeagueId } from "./types";

const team = (abbr: string) => ({ id: abbr, league: "nba" as const, name: abbr, abbr });
const detail = (odds: GameDetail["odds"], league: LeagueId = "nba"): GameDetail => ({
  game: { id: "g", league, startsAt: "2026-12-31T23:00:00Z", home: team("H"), away: team("A") }, odds, homeLog: [], awayLog: [], pricesAt: "2026-12-31T17:12:00Z",
});
const dk = { bookId: "draftkings", bookName: "DraftKings", moneyline: { home: -120, away: 100 }, spread: { homeLine: -2, home: -110, away: -110 } };
const lines: GameLines = {
  at: "2026-12-31T17:03:00Z",
  win: [{ bookId: "draftkings", bookName: "DraftKings", a: -500, b: 400 }, { bookId: "caesars", bookName: "Caesars", a: -130, b: 110 }],
  spread: [{ bookName: "Caesars", lines: [[-2.5, -108, -112], [-3.5, 130, null]] }, { bookName: "theScore Bet", lines: [[-4.5, 150, null]] }],
  total: [{ bookName: "DraftKings", lines: [[220.5, -110, -110]] }],
};

describe("more sportsbooks", () => {
  it("adds missing books and bets without touching the main feed's prices", () => {
    const { odds, pricesAt, more } = withMoreBooks(detail([dk]), lines);
    expect(odds).toEqual([
      { bookId: "caesars", bookName: "Caesars", moneyline: { home: -130, away: 110 }, spread: { homeLine: -2.5, home: -108, away: -112 } },
      { ...dk, total: { line: 220.5, over: -110, under: -110 } },
    ]);
    expect(pricesAt).toBe("2026-12-31T17:12:00Z");
    expect(more).toEqual({ books: ["DraftKings", "Caesars"], at: lines.at });
  });
  it("prices a game the main feed hasn't priced yet", () => {
    const filled = withMoreBooks(detail([]), lines);
    expect(filled.odds.map((o) => o.bookName)).toEqual(["Caesars", "DraftKings"]);
    expect(filled.pricesAt).toBe(lines.at);
    expect(filled.more).toBeUndefined();
  });
  it("sees one book under two names, and leaves games alone when there's nothing to add", () => {
    const old = detail([{ bookId: "espnbet", bookName: "ESPN BET", moneyline: { home: -110, away: -110 } }]);
    expect(withMoreBooks(old, { spread: [], total: [], win: [{ bookId: "x", bookName: "theScore Bet", a: -150, b: 130 }] })).toBe(old);
    for (const none of [undefined, null, { spread: [], total: [] }]) { const d = detail([dk]); expect(withMoreBooks(d, none)).toBe(d); }
    const fight = detail([dk], "mma");
    expect(withMoreBooks(fight, lines)).toBe(fight);
  });
});
