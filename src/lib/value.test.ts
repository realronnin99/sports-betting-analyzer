import { describe, expect, it } from "vitest";
import { sampleProvider } from "./data/sample/provider";
import { settleBets, type GameResult } from "./results";
import type { BookOdds, GameDetail, LeagueId } from "./types";
import { judgeClose, needsClose, recordPicks, SAMPLE_HOURS_AHEAD, scanValue, summarizeClose, summarizeRecord } from "./value";

const findValue = (...args: Parameters<typeof scanValue>) => scanValue(...args).picks;
const NOW = Date.parse("2027-01-02T15:00:00Z");
const HOUR = 3_600_000;
const book = (n: number, home: number, away: number): BookOdds => ({ bookId: `b${n}`, bookName: `Book ${n}`, moneyline: { home, away } });
const detail = (odds: BookOdds[], { league = "nfl", hours = 5, id = "nfl_1" }: { league?: LeagueId; hours?: number; id?: string } = {}): GameDetail => ({
  game: { id, league, startsAt: new Date(NOW + hours * HOUR).toISOString(), home: { id: "h", league, name: "Cincinnati Bengals", abbr: "CIN" }, away: { id: "a", league, name: "Baltimore Ravens", abbr: "BAL" } },
  odds, homeLog: [], awayLog: [],
});
/** Three books at even -110s, so fair is exactly 50%. */
const even = [book(1, -110, -110), book(2, -110, -110), book(3, -110, -110)];

describe("findValue", () => {
  it("compares the best price with the other books' average", () => {
    const [pick, ...rest] = findValue([detail([...even, book(4, 106, -126)])], NOW);
    expect(rest).toEqual([]);
    expect(pick).toMatchObject({ id: "nfl_1", market: "Moneyline", selection: "CIN", event: "BAL @ CIN", book: "Book 4", odds: 106, fairOdds: 100, otherBooks: 3 });
    expect(pick.edge).toBeCloseTo(0.03);
  });
  it("skips small edges, likely mistakes, and markets with too few books", () => {
    expect(findValue([detail([...even, book(4, 102, -122)])], NOW)).toEqual([]);
    expect(findValue([detail([...even, book(4, 130, -150)])], NOW)).toEqual([]);
    expect(findValue([detail([...even.slice(1), book(4, 106, -126)])], NOW)).toEqual([]);
  });
  it("only uses games it can grade that start within a day", () => {
    const odds = [...even, book(4, 106, -126)];
    expect(findValue([detail(odds, { hours: 25 }), detail(odds, { hours: -1 }), detail(odds, { league: "ncaab" })], NOW)).toEqual([]);
  });
  it("never compares prices at different lines", () => {
    const spread = (n: number, homeLine: number, home: number, away: number): BookOdds => ({ bookId: `b${n}`, bookName: `Book ${n}`, spread: { homeLine, home, away } });
    const same = [1, 2, 3].map((n) => spread(n, -3, -110, -110));
    expect(findValue([detail([...same, spread(4, -3.5, 106, -126)])], NOW)).toEqual([]);
    expect(findValue([detail([...same, spread(4, -3, -126, 106)])], NOW)[0]).toMatchObject({ market: "Spread", selection: "BAL +3", odds: 106 });
  });
  it("ignores old prices and says what it looked at", () => {
    const at = (hours: number) => new Date(NOW - hours * HOUR).toISOString();
    const good = [...even, book(4, 106, -126)];
    const scan = scanValue([
      { ...detail(good, { id: "nfl_old" }), pricesAt: at(9) },
      { ...detail(good, { id: "nba_new", league: "nba" }), pricesAt: at(7) },
      { ...detail(even.slice(1), { id: "nba_thin", league: "nba" }), pricesAt: at(7) },
    ], NOW);
    expect(scan).toMatchObject({ checked: 2, thin: 1, waiting: ["nfl"] });
    expect(scan.picks.map((p) => p.id)).toEqual(["nba_new"]);
    expect(scanValue([], NOW)).toEqual({ picks: [], checked: 0, thin: 0, waiting: [] });
  });
  it("has examples to show with sample data", async () => {
    const picks = findValue(await sampleProvider.listGames(), Date.now(), SAMPLE_HOURS_AHEAD);
    expect(picks.length).toBeGreaterThan(0);
    expect(new Set(picks.map((p) => p.id)).size).toBe(picks.length);
  });
});

describe("the record", () => {
  const [pick] = findValue([detail([...even, book(4, 106, -126)])], NOW);
  it("keeps the first price and ignores later ones", () => {
    const first = recordPicks([], [pick], NOW);
    expect(first).toHaveLength(1);
    expect(recordPicks(first, [{ ...pick, odds: 150, selection: "BAL" }], NOW + HOUR)).toBe(first);
    expect(recordPicks([], [pick], NOW + 6 * HOUR)).toEqual([]);
  });
  it("counts losses, and never hides a pick it couldn't grade", async () => {
    const other = { ...pick, id: "nfl_2", selection: "BAL" };
    const record = recordPicks([], [pick, other], NOW);
    const game: GameResult = { startsAt: pick.startsAt, home: "Cincinnati Bengals", away: "Baltimore Ravens", homeScore: 27, awayScore: 24, players: {} };
    const later = NOW + 48 * HOUR;
    const graded = await settleBets(record, later, async () => [game]);
    expect(graded.map((b) => b.result)).toEqual(["won", "lost"]);
    expect(summarizeRecord(graded, later)).toMatchObject({ won: 1, lost: 1, profit: 0.6, waiting: 0, ungraded: 0 });
    expect(summarizeRecord(record, later)).toMatchObject({ waiting: 2, ungraded: 0 });
    expect(summarizeRecord(record, NOW + 20 * 24 * HOUR)).toMatchObject({ waiting: 0, ungraded: 2 });
  });
});

describe("closing prices for picks", () => {
  const line = (n: number, homeLine: number, home = -110, away = -110): BookOdds => ({ bookId: `b${n}`, bookName: `Book ${n}`, spread: { homeLine, home, away }, total: { line: 47.5 - homeLine, over: -110, under: -110 } });
  const pick = (market: "Moneyline" | "Spread" | "Total", selection: string, odds = 106) =>
    ({ id: "nfl_1", league: "nfl" as const, event: "BAL @ CIN", market, selection, book: "Book 4", odds, stake: 10, result: "pending" as const, placedAt: new Date(NOW).toISOString(), startsAt: new Date(NOW + HOUR).toISOString() });
  it("compares with the other books, not the pick's own", () => {
    const close = judgeClose(pick("Moneyline", "CIN"), detail([...even, book(4, 300, -400)]));
    expect(close).toMatchObject({ beat: true });
    expect(close?.edge).toBeCloseTo(0.03, 5);
    expect(judgeClose(pick("Moneyline", "CIN"), detail([1, 2, 3].map((n) => book(n, 130, -150))))?.beat).toBe(false);
    expect(judgeClose(pick("Moneyline", "CIN"), detail(even.slice(1)))).toBeNull();
  });
  it("credits a line that moved the pick's way", () => {
    const moved = detail([line(1, -4), line(2, -4), line(3, -4.5)]);
    expect(judgeClose(pick("Spread", "CIN −3"), moved)).toEqual({ beat: true });
    expect(judgeClose(pick("Spread", "BAL +3"), moved)).toEqual({ beat: false });
    expect(judgeClose(pick("Total", "Over 50"), moved)).toEqual({ beat: true });
    expect(judgeClose(pick("Total", "Under 50"), moved)).toEqual({ beat: false });
    expect(judgeClose(pick("Spread", "BAL +4"), detail([line(1, -4), line(2, -4), line(3, -4)]))?.edge).toBeCloseTo(0.03, 5);
  });
  it("waits until just before the game and sums up", () => {
    const p = pick("Moneyline", "CIN");
    expect([NOW - HOUR, NOW, NOW + HOUR].map((t) => needsClose(p, t))).toEqual([false, true, false]);
    expect(summarizeClose([p])).toBeNull();
    expect(summarizeClose([p, { ...p, close: { beat: true, edge: 0.04 } }, { ...p, close: { beat: false } }])).toEqual({ picks: 2, beat: 1, average: 0.04 });
  });
});
