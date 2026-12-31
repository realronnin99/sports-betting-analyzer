import { describe, expect, it } from "vitest";
import { atMine, bookLabel, isMine, LIVE_BOOKS, mineFirst, readBooks, writeBooks } from "./books";
import { BOOK_NAMES } from "./data/live/odds-api";
import { PROP_BOOKS } from "./data/live/props-api";
import { bestPrice } from "./lines";
import { mergeDocs, readDoc } from "./sync-doc";
import { toPropRow } from "./prop-row";
import type { BookOdds, GameDetail, PropMarket } from "./types";
import { scanValue } from "./value";

const names = (list: string[], mine: string[]) => atMine(list, mine, (x) => x);

describe("my sportsbooks", () => {
  it("offers every sportsbook the feeds have", () => {
    expect([...LIVE_BOOKS].sort()).toEqual([...new Set([...Object.values(BOOK_NAMES), ...Object.values(PROP_BOOKS)])].sort());
  });
  it("survives the cookie and ignores junk", () => {
    expect(writeBooks(["ESPN BET", "DraftKings", "DraftKings"])).toBe("espnbet.draftkings");
    expect(readBooks("espnbet.draftkings")).toEqual(["espnbet", "draftkings"]);
    for (const x of [undefined, "", "...", "<b>.A B"]) expect(readBooks(x)).toEqual([]);
  });
  it("shares the latest choice between devices, and copies from before it was shared", () => {
    const pick = (books: string[], hour: number) => readDoc({ books: { books, updatedAt: `2027-01-01T0${hour}:00:00Z` } });
    expect(mergeDocs(pick(["fanduel"], 1), pick(["caesars"], 2)).books?.books).toEqual(["caesars"]);
    // Going back to every sportsbook is a choice too.
    expect(mergeDocs(pick([], 3), pick(["caesars"], 2)).books?.books).toEqual([]);
    expect(mergeDocs(readDoc({}), pick(["caesars"], 2)).books?.books).toEqual(["caesars"]);
    for (const books of [{ books: ["<b>"], updatedAt: "2027-01-01T00:00:00Z" }, { books: ["fanduel"], updatedAt: "x" }, { books: "fanduel" }]) expect(readDoc({ books }).books).toBeNull();
  });
  it("counts theirs, or everyone's when none is picked or listed", () => {
    expect(isMine("ESPNBet", ["espnbet"])).toBe(true);
    expect(names(["FanDuel", "ESPN BET"], ["espnbet"])).toEqual(["ESPN BET"]);
    expect(names(["FanDuel", "BetMGM"], ["espnbet"])).toEqual(["FanDuel", "BetMGM"]);
    expect(names(["FanDuel", "BetMGM"], [])).toEqual(["FanDuel", "BetMGM"]);
    expect([bookLabel("FanDuel", ["espnbet"]), bookLabel("FanDuel", []), bookLabel("FanDuel", ["fanduel"])]).toEqual(["FanDuel (not yours)", "FanDuel", "FanDuel"]);
    expect(mineFirst(["A", "B", "C"], ["c"], (x) => x)).toEqual(["C", "A", "B"]);
  });
  it("finds their best price on each side of a line", () => {
    const prices = [{ book: "FanDuel", over: 150, under: -110 }, { book: "Caesars", over: 120, under: null }];
    expect(bestPrice(prices, "over", ["caesars"])).toEqual({ book: "Caesars", odds: 120 });
    // Caesars has no under, so the best elsewhere stands in.
    expect(bestPrice(prices, "under", ["caesars"])).toEqual({ book: "FanDuel", odds: -110 });
  });
  it("changes a prop's best price but not its fair chance", () => {
    const game = { id: "g", league: "nba" as const, startsAt: "2026-12-31T23:00:00Z", home: { id: "h", league: "nba" as const, name: "New York Knicks", abbr: "NYK" }, away: { id: "a", league: "nba" as const, name: "Boston Celtics", abbr: "BOS" } };
    const prop = { id: "p", game, player: { id: "x", name: "X", position: "", team: null }, stat: "Points", kind: "count", log: [], odds: [{ bookId: "fd", bookName: "FanDuel", line: 10.5, over: 120, under: -140 }, { bookId: "cz", bookName: "Caesars", line: 10.5, over: 105, under: -125 }] } as unknown as PropMarket;
    const [all, mine] = [toPropRow(prop), toPropRow(prop, true, ["caesars"])];
    expect([all.best?.over.book, mine.best?.over.book, mine.best?.under.book]).toEqual(["FanDuel", "Caesars", "Caesars"]);
    expect(mine.lines).toEqual([[10.5, 105, "Caesars", -125, "Caesars"]]);
    expect(mine.marketOver).toBe(all.marketOver);
  });
  it("only finds value at their sportsbooks, judged against all the others", () => {
    const now = Date.parse("2026-12-31T12:00:00Z");
    const ml = (bookName: string, home: number, away: number): BookOdds => ({ bookId: bookName, bookName, moneyline: { home, away } });
    const game = { id: "g", league: "nba" as const, startsAt: "2026-12-31T23:00:00Z", home: { id: "h", league: "nba" as const, name: "New York Knicks", abbr: "NYK" }, away: { id: "a", league: "nba" as const, name: "Boston Celtics", abbr: "BOS" } };
    const games = [{ game, odds: [ml("FanDuel", 112, -122), ml("Caesars", 110, -122), ml("B", -110, -110), ml("C", -110, -110), ml("D", -110, -110)], homeLog: [], awayLog: [] }] as unknown as GameDetail[];
    expect(scanValue(games, now).picks[0]).toMatchObject({ book: "FanDuel" });
    expect(scanValue(games, now, undefined, ["caesars"]).picks[0]).toMatchObject({ book: "Caesars", odds: 110, otherBooks: 4 });
    expect(scanValue(games, now, undefined, ["b"])).toMatchObject({ picks: [], checked: 1, thin: 0 });
  });
});
