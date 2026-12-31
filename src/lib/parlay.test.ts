import { describe, expect, it } from "vitest";
import type { BetDraft } from "./bet-link";
import { rankFriends, tallySince, type FriendRecord } from "./friends";
import { hasSameGame, MAX_PARLAY, parlayBooks, readParlay, togglePick } from "./parlay";
import type { PickPrice } from "./slip-check";
import type { Bet } from "./types";

const now = Date.parse("2026-12-31T12:00:00Z");
const draft = (over: Partial<BetDraft> = {}): BetDraft => ({ league: "nba", event: "BOS @ NYK", market: "Moneyline", selection: "NYK", book: "FanDuel", odds: -110, startsAt: "2026-12-31T23:00:00Z", fromSampleData: false, ...over });
const other = draft({ event: "MIA @ OKC", selection: "OKC" });
const price = (gameId: string, quotes: [string, number][]): PickPrice => ({ found: true, gameId, event: "x", startsAt: "2026-12-31T23:00:00Z", fair: 0.5, margin: 0.04, books: 2, quotes: quotes.map(([book, odds]) => ({ book, odds })) });

describe("parlay", () => {
  it("adds, takes out and swaps picks", () => {
    const one = togglePick([], draft(), now);
    expect(one).toMatchObject({ did: "added", picks: [{ selection: "NYK" }] });
    expect(togglePick(one.picks, other, now)).toMatchObject({ did: "added", picks: [{ selection: "NYK" }, { selection: "OKC" }] });
    expect(togglePick(one.picks, draft(), now)).toEqual({ did: "removed", picks: [] });
    expect(togglePick(one.picks, draft({ selection: "BOS" }), now)).toMatchObject({ did: "swapped", picks: [{ selection: "BOS" }] });
  });
  it("keeps one line per prop, but different players and stats together", () => {
    const prop = (selection: string) => draft({ market: "Player prop", selection });
    const { picks } = togglePick([prop("Josh Hart Over 11.5 points")], prop("Josh Hart Under 12.5 points"), now);
    expect(picks).toHaveLength(1);
    expect(togglePick(picks, prop("Josh Hart Over 7.5 rebounds"), now).picks).toHaveLength(2);
    expect(togglePick(picks, prop("Jayson Tatum Over 11.5 points"), now).picks).toHaveLength(2);
  });
  it("drops started games, and stops at the limit", () => {
    expect(togglePick([draft({ startsAt: "2026-12-31T10:00:00Z" })], other, now).picks).toEqual([other]);
    const full = Array.from({ length: MAX_PARLAY }, (_, i) => draft({ event: `A${i} @ B` }));
    expect(togglePick(full, other, now)).toEqual({ did: "full", picks: full });
  });
  it("spots picks from one game", () => {
    expect(hasSameGame([draft(), other])).toBe(false);
    expect(hasSameGame([draft(), draft({ market: "Total", selection: "Over 220.5" })])).toBe(true);
    // The start time was corrected after the first pick, and then a doubleheader.
    const total = (startsAt: string) => draft({ market: "Total", selection: "Over 220.5", startsAt });
    expect(hasSameGame([draft({ startsAt: "2026-12-31T21:00:00Z" }), total("2026-12-31T21:10:00Z")])).toBe(true);
    expect(hasSameGame([draft({ startsAt: "2026-12-31T17:00:00Z" }), total("2026-12-31T21:00:00Z")])).toBe(false);
  });
  it("pays only at books that list every pick, best first", () => {
    const r = parlayBooks([price("1", [["FanDuel", 100], ["ESPN BET", 110], ["BetMGM", 300]]), price("2", [["ESPNBet", 100], ["FanDuel", 100]])]);
    expect(r).toEqual({ full: [{ book: "ESPN BET", odds: 320 }, { book: "FanDuel", odds: 300 }], closest: null });
    expect(parlayBooks([price("1", [["FanDuel", 100]]), { found: false, why: "line" }])).toEqual({ full: [], closest: { book: "FanDuel", has: 1 } });
  });
  it("ignores damaged storage", () => {
    expect(readParlay({ isOn: true, picks: [draft(), null, { league: "x" }, { ...draft(), odds: 5 }] })).toEqual({ isOn: true, picks: [draft()] });
    for (const x of [null, 3, "x", {}, { picks: 1 }]) expect(readParlay(x)).toEqual({ isOn: false, picks: [] });
  });
});

describe("leaderboard", () => {
  const won = (startsAt: string, result: Bet["result"] = "won"): Bet => ({ id: startsAt, league: "nba", event: "e", market: "Moneyline", selection: "NYK", book: "", odds: 100, stake: 1, result, placedAt: startsAt, startsAt });
  it("counts results by the day of the game", () => {
    const picks = [won("2026-12-30T23:00:00Z"), won("2026-12-20T23:00:00Z", "lost"), won("2026-12-31T23:00:00Z", "pending"), won("2026-10-01T23:00:00Z")];
    expect(tallySince(picks, now, 7)).toEqual({ won: 1, lost: 0, push: 0, profit: 1 });
    expect(tallySince(picks, now, 30)).toEqual({ won: 1, lost: 1, push: 0, profit: 0 });
  });
  it("ranks by profit, shares ties and leaves out those without results", () => {
    const none = { won: 0, lost: 0, push: 0, profit: 0 };
    const rec = (name: string, w: number, l: number, profit: number): FriendRecord => ({ id: name, name, won: w, lost: l, push: 0, profit, recent: { week: none, month: none }, open: [] });
    const { ranked, waiting } = rankFriends([rec("Ann", 1, 1, 0.5), rec("Bo", 0, 2, -2), rec("Cy", 3, 2, 0.5), rec("Di", 0, 0, 0)], "all");
    expect(ranked.map((x) => [x.r.name, x.rank])).toEqual([["Cy", 1], ["Ann", 1], ["Bo", 3]]);
    expect(waiting.map((r) => r.name)).toEqual(["Di"]);
    expect(rankFriends([rec("Ann", 1, 1, 0.5)], "week").ranked).toEqual([]);
  });
});
