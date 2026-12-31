import { describe, expect, it } from "vitest";
import { pricePick, readPicks, reportSlip, type CheckPick, type PickPrice } from "./slip-check";
import type { GameDetail, PropMarket } from "./types";

const now = Date.parse("2026-12-30T12:00:00Z");
const team = (name: string, abbr: string) => ({ id: abbr, league: "nfl" as const, name, abbr });
const game = { id: "g1", league: "nfl" as const, startsAt: "2026-12-31T01:00:00Z", home: team("Cincinnati Bengals", "CIN"), away: team("Baltimore Ravens", "BAL") };
const book = (bookName: string, home: number, away: number, line = -3) => ({ bookId: bookName, bookName, moneyline: { home, away }, spread: { homeLine: line, home: -110, away: -110 }, total: { line: 47.5, over: -110, under: -110 } });
const games: GameDetail[] = [{ game, odds: [book("A", -150, 130), book("B", -140, 120), book("C", -145, 135, -3.5)], homeLog: [], awayLog: [], pricesAt: "2026-12-30T11:00:00Z" }];
const props: PropMarket[] = [{ id: "p", game, player: { id: "j", name: "Joe Burrow", position: "" }, stat: "Passing yards", kind: "continuous", log: [], odds: [{ bookId: "A", bookName: "A", line: 249.5, over: -110, under: -110 }] }];
const pick = (over: Partial<CheckPick>): CheckPick => ({ league: "nfl", event: "BAL @ CIN", market: "Moneyline", selection: "CIN", ...over });
const check = (over: Partial<CheckPick>, at = now) => pricePick(pick(over), games, props, at);
const priced = (p: PickPrice) => { if (!p.found) throw new Error(p.why); return p; };

describe("checking a slip", () => {
  it("prices a winner and lists the best book first", () => {
    const p = priced(check({ selection: "Baltimore Ravens" }));
    expect(p.quotes).toEqual([{ book: "C", odds: 135 }, { book: "A", odds: 130 }, { book: "B", odds: 120 }]);
    expect(p.fair).toBeGreaterThan(0.41);
    expect(p.fair).toBeLessThan(0.44);
    expect(p).toMatchObject({ event: "BAL @ CIN", books: 3, pricesAt: "2026-12-30T11:00:00Z" });
  });
  it("finds the game from the team alone, but not for a total", () => {
    expect(check({ event: "", selection: "Bengals -3", market: "Spread" })).toMatchObject({ found: true, books: 2 });
    expect(check({ event: "", selection: "Over 47.5", market: "Total" })).toEqual({ found: false, why: "game" });
  });
  it("only compares the same line", () => {
    expect(check({ selection: "BAL +3.5", market: "Spread" })).toMatchObject({ found: true, books: 1 });
    expect(check({ selection: "CIN -7", market: "Spread" })).toEqual({ found: false, why: "line", line: -3 });
    expect(check({ selection: "BAL +7", market: "Spread" })).toEqual({ found: false, why: "line", line: 3 });
  });
  it("handles props, treating 250+ as over 249.5", () => {
    expect(check({ market: "Player prop", selection: "Joe Burrow 250+, Passing Yards", event: "" })).toMatchObject({ found: true, fair: 0.5 });
    expect(check({ market: "Player prop", selection: "Joe Burrow Under 249.5, Passing Yards O/U" })).toMatchObject({ found: true });
    expect(check({ market: "Player prop", selection: "Joe Burrow Over 260.5 Passing Yards" })).toEqual({ found: false, why: "line", line: 249.5 });
    expect(check({ market: "Player prop", selection: "Nobody Over 1.5 Passing Yards" })).toEqual({ found: false, why: "price" });
  });
  it("prices lines besides the main one, even with one side", () => {
    const more = [{ ...props[0], alts: [{ bookName: "A", lines: [[239.5, -150, 120], [229.5, -210, null]] as [number, number, number | null][] }] }];
    const at = (selection: string) => pricePick(pick({ market: "Player prop", selection }), games, more, now);
    expect(priced(at("Joe Burrow Over 239.5 Passing Yards")).fair).toBeGreaterThan(0.55);
    expect(at("Joe Burrow Under 239.5 Passing Yards")).toMatchObject({ quotes: [{ book: "A", odds: 120 }] });
    const oneSided = at("Joe Burrow Over 229.5 Passing Yards");
    expect(oneSided).toMatchObject({ found: true, fair: null, quotes: [{ book: "A", odds: -210 }] });
    expect(reportSlip([oneSided], -210)).toMatchObject({ fair: null, verdict: null });
    expect(at("Joe Burrow Under 229.5 Passing Yards")).toEqual({ found: false, why: "line", line: 249.5 });
  });
  it("prices a game's other lines, from either team's side", () => {
    const lines = new Map([["g1", { spread: [{ bookName: "A", lines: [[-7.5, 190, -240], [-3, 500, -900]] as [number, number, number][] }], total: [{ bookName: "A", lines: [[40.5, -300, null]] as [number, number, null][] }], at: "2026-12-30T18:00:00Z" }]]);
    const at = (market: "Spread" | "Total", selection: string) => pricePick(pick({ market, selection }), games, [], now, undefined, lines);
    expect(at("Spread", "CIN -7.5")).toMatchObject({ found: true, quotes: [{ book: "A", odds: 190 }], pricesAt: "2026-12-30T18:00:00Z" });
    expect(at("Spread", "BAL +7.5")).toMatchObject({ found: true, quotes: [{ book: "A", odds: -240 }] });
    // The main feed's own price wins at its line.
    expect(at("Spread", "CIN -3")).toMatchObject({ books: 2, quotes: [{ book: "A", odds: -110 }, { book: "B", odds: -110 }], pricesAt: "2026-12-30T11:00:00Z" });
    expect(at("Total", "Over 40.5")).toMatchObject({ found: true, fair: null });
    expect(at("Spread", "BAL +9.5")).toEqual({ found: false, why: "line", line: 3 });
  });
  it("adds books that only the other feed has to who wins", () => {
    const at = (win?: object[]) => priced(pricePick(pick({ market: "Moneyline", selection: "BAL" }), games, [], now, undefined, new Map([["g1", { spread: [], total: [], win } as never]])));
    const before = at();
    const after = at([{ bookId: "d", bookName: "D", a: -900, b: 600 }, { bookId: "a", bookName: "a", a: -900, b: 700 }]);
    expect(after.quotes[0]).toEqual({ book: "D", odds: 600 });
    // A book both feeds have keeps the main feed's price.
    expect(after.quotes).toHaveLength(before.quotes.length + 1);
  });
  it("uses the other feed when the main one left spreads out", () => {
    const bare = games.map((g) => ({ ...g, odds: g.odds.map(({ bookId, bookName, moneyline }) => ({ bookId, bookName, moneyline })) }));
    const lines = new Map([["g1", { spread: [{ bookName: "A", lines: [[-3.5, -110, -110], [-7.5, 190, -240]] as [number, number, number][] }], total: [] }]]);
    const at = (selection: string) => pricePick(pick({ market: "Spread", selection }), bare, [], now, undefined, lines);
    expect(at("CIN -7.5")).toMatchObject({ found: true, quotes: [{ book: "A", odds: 190 }] });
    expect(at("BAL +9.5")).toEqual({ found: false, why: "line", line: 3.5 });
  });
  it("won't price started games, parts of games or unknown teams", () => {
    expect(check({}, Date.parse(game.startsAt) + 1)).toEqual({ found: false, why: "game" });
    expect(check({ selection: "CIN -0.5 (1st Half)", market: "Spread" })).toEqual({ found: false, why: "wording" });
    expect(check({ event: "NYJ @ MIA", selection: "MIA" })).toEqual({ found: false, why: "game" });
  });
  it("judges a single price", () => {
    const half = check({ market: "Total", selection: "Over 47.5" });
    expect(reportSlip([half], -110)).toMatchObject({ fair: 0.5, verdict: "typical", singlesEdge: null });
    expect(reportSlip([half], 105).verdict).toBe("better");
    expect(reportSlip([half], -130).verdict).toBe("poor");
    expect(reportSlip([half], 200).verdict).toBe("suspicious");
  });
  it("shows what a parlay costs next to single bets", () => {
    const leg = (id: string): PickPrice => ({ ...priced(check({ market: "Total", selection: "Over 47.5" })), gameId: id });
    const r = reportSlip([leg("1"), leg("2"), leg("3")], 596);
    expect(r.fair).toBeCloseTo(0.125);
    expect(r.edge).toBeCloseTo(-0.13, 2);
    expect(r.verdict).toBe("typical");
    expect(r.singlesEdge).toBeCloseTo(-0.0455, 3);
    expect(reportSlip([leg("1"), leg("2"), leg("3")], 450).verdict).toBe("poor");
  });
  it("doesn't guess at same-game or partly priced parlays", () => {
    const leg = check({ market: "Total", selection: "Over 47.5" });
    expect(reportSlip([leg, leg], 260)).toMatchObject({ fair: null, verdict: null, sameGame: true });
    expect(reportSlip([leg, { found: false, why: "price" }], 260)).toMatchObject({ fair: null, sameGame: false });
  });
  it("refuses junk requests", () => {
    expect(readPicks([pick({})])).toEqual([pick({})]);
    for (const x of [null, [], [{}], [pick({ selection: " " })], [pick({ selection: "x".repeat(200) })], Array(21).fill(pick({}))]) expect(readPicks(x)).toBeNull();
  });
});
