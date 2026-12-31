import { describe, expect, it, vi } from "vitest";
import { parseDraft, trackHref } from "./bet-link";
import { parseBets } from "./bet-store";
import { betProfit, betsToCsv, groupSummaries, isBet, isRepeat, profitHistory, summarize } from "./bets";
import { periodStart, staked } from "./limits";
import { mirrorBets } from "./mirror";
import { weekRecap } from "./recap";
import { betCard } from "./share-card";
import { resolveProvider } from "./data";
import { sampleBets } from "./data/sample/bets";
import { createSampleProvider } from "./data/sample/provider";
import { bestBooks, compare, consensus, gameMarket, propMarket, type TwoWay } from "./market";
import { homeCover, overTotal, projectDetail, projectGame, teamForm } from "./model/game";
import { hitRate, projectProp } from "./model/prop";
import { americanToDecimal, decimalToAmerican, expectedValue, impliedProbability, isValidAmerican, removeVig } from "./odds";
import { countPmf, countSplit, normalCdf, normalSplit, wilson } from "./stats";
import type { Bet } from "./types";
import { parseMoney, parseOdds } from "./typed";

vi.mock("next/cache", () => ({ unstable_cache: <T,>(f: T) => f }));

const NOW = new Date("2026-03-10T15:00:00Z");
const provider = createSampleProvider(() => NOW);

const bet = (over: Partial<Bet>): Bet => ({
  id: "1", league: "nfl", event: "BUF @ KC", market: "Moneyline", selection: "KC", book: "X", odds: -110, stake: 11,
  result: "pending", placedAt: "2026-01-01T00:00:00Z", ...over,
});

describe("odds", () => {
  it("converts between formats", () => {
    expect(americanToDecimal(150)).toBeCloseTo(2.5);
    expect(americanToDecimal(-200)).toBeCloseTo(1.5);
    expect(impliedProbability(-110)).toBeCloseTo(0.5238, 4);
    for (const o of [-1000, -110, 100, 101, 250]) expect(decimalToAmerican(americanToDecimal(o))).toBe(o);
  });
  it("rejects impossible odds", () => {
    for (const o of [0, 99, -99, NaN, Infinity]) expect(isValidAmerican(o)).toBe(false);
    expect(() => americanToDecimal(50)).toThrow(RangeError);
  });
  it("removes the margin", () => {
    const f = removeVig(-110, -110);
    expect(f.a).toBeCloseTo(0.5);
    expect(f.margin).toBeCloseTo(0.0476, 4);
    const g = removeVig(-200, 170);
    expect(g.a + g.b).toBeCloseTo(1);
  });
  it("computes expected value, returning the stake on a push", () => {
    expect(expectedValue(0.5, 100)).toBeCloseTo(0);
    expect(expectedValue(0.5, -110)).toBeCloseTo(-0.0455, 4);
    expect(expectedValue(0.45, 100, 0.1)).toBeCloseTo(0);
  });
  it("parses typed odds", () => {
    expect(parseOdds(" +120 ")).toBe(120);
    expect(parseOdds("−110")).toBe(-110);
    expect(parseOdds("Even")).toBe(100);
    for (const t of ["", "50", "1.91", "abc", "-1e5"]) expect(parseOdds(t)).toBeNull();
    expect(["25", "$25.50", " 1,000 ", "$ 12,345.6", ".5"].map(parseMoney)).toEqual([25, 25.5, 1000, 12345.6, 0.5]);
    for (const t of ["", "$", ".", "10,50", "1,00", "-5", "1e3", "5.123", "99,999,999"]) expect(parseMoney(t)).toBeNull();
  });
});

describe("statistics", () => {
  it("matches known normal values", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
    expect(normalCdf(-1.2816)).toBeCloseTo(0.1, 4);
  });
  it("assigns push probability only to whole-number lines", () => {
    expect(normalSplit(3, 13, 2.5).push).toBeCloseTo(0, 9);
    const s = normalSplit(3, 13, 3);
    expect(s.push).toBeGreaterThan(0.02);
    expect(s.over + s.under + s.push).toBeCloseTo(1, 9);
  });
  it("builds count distributions with the requested mean and variance", () => {
    for (const [m, v] of [[2, 2], [6, 9], [25, 60]]) {
      const pmf = countPmf(m, v, 400);
      const mu = pmf.reduce((a, p, k) => a + p * k, 0);
      expect(pmf.reduce((a, p) => a + p, 0)).toBeCloseTo(1, 6);
      expect(mu).toBeCloseTo(m, 4);
      expect(pmf.reduce((a, p, k) => a + p * (k - mu) ** 2, 0)).toBeCloseTo(v, 3);
    }
    expect(countSplit(1, 1, 0.5).under).toBeCloseTo(Math.exp(-1), 6);
    expect(countSplit(2, 2, 2).push).toBeCloseTo(2 * Math.exp(-2), 6);
  });
  it("gives wide ranges for small samples", () => {
    const small = wilson(4, 5);
    const large = wilson(80, 100);
    expect(small.hi - small.lo).toBeGreaterThan(large.hi - large.lo);
    expect(wilson(0, 0)).toEqual({ lo: 0, hi: 1 });
  });
});

describe("market", () => {
  const q = (bookId: string, line: number, a: number, b: number): TwoWay => ({ bookId, bookName: bookId, line, a, b });
  it("prefers the better line, then the better price", () => {
    const spreads = [q("x", -3.5, 100, -120), q("y", -3, -120, 100), q("z", -3, -115, -105)];
    expect([...bestBooks(spreads, "a", "spread")]).toEqual(["z"]);
    expect([...bestBooks(spreads, "b", "spread")]).toEqual(["x"]);
    const totals = [q("x", 45.5, -110, -110), q("y", 46.5, -110, -110)];
    expect([...bestBooks(totals, "a", "total")]).toEqual(["x"]);
    expect([...bestBooks(totals, "b", "total")]).toEqual(["y"]);
  });
  it("averages only books sharing the most common line", () => {
    const c = consensus([q("x", 1, -110, -110), q("y", 1, -110, -110), q("z", 2, 300, -400)])!;
    expect(c).toMatchObject({ line: 1, books: 2 });
    expect(c.a).toBeCloseTo(0.5);
    expect(consensus([])).toBeNull();
    const lines = (...xs: number[]) => consensus(xs.map((x) => q(`b${x}`, x, -110, -110)))!.line;
    expect(lines(288.5, 277.5, 279.5, 282.5, 284.5)).toBe(282.5);
    expect(lines(8, 1)).toBe(1);
    expect(lines(1, 8)).toBe(1);
  });
  it("flags whether the market is inside the model range", () => {
    expect(compare({ p: 0.6, lo: 0.5, hi: 0.7 }, 0.52).withinUncertainty).toBe(true);
    expect(compare({ p: 0.6, lo: 0.55, hi: 0.7 }, 0.52).withinUncertainty).toBe(false);
  });
});

describe("game model", () => {
  const log = (pf: number, pa: number, n = 10) =>
    Array.from({ length: n }, () => ({ date: NOW.toISOString(), opponent: "X", isHome: true, pointsFor: pf, pointsAgainst: pa }));
  it("favors the stronger team, and home when teams are equal", () => {
    expect(projectGame("nfl", log(28, 17), log(17, 28))!.homeWin.p).toBeGreaterThan(0.65);
    const even = projectGame("nfl", log(22.5, 22.5), log(22.5, 22.5))!;
    expect(even.margin.mean).toBeCloseTo(1.8);
    expect(even.homeWin.p).toBeGreaterThan(0.5);
  });
  it("makes no projection from too few games", () => {
    expect(projectGame("nfl", log(20, 20, 2), log(20, 20))).toBeNull();
    expect(projectGame("nfl", [], [])).toBeNull();
  });
  it("counts records, spreads and totals", () => {
    const f = teamForm([{ ...log(24, 20, 1)[0], closingSpread: -3.5, closingTotal: 44 }, { ...log(20, 23, 1)[0], closingSpread: 2.5, closingTotal: 40 }]);
    expect(f).toMatchObject({ wins: 1, losses: 1, ats: { w: 1, l: 1, p: 0 }, overs: { o: 1, u: 0, p: 1 } });
  });
});

describe("sample data", () => {
  it("covers every league, is labelled, repeatable and upcoming", async () => {
    expect(provider.info.isSimulated).toBe(true);
    const games = await provider.listGames();
    expect(new Set(games.map((g) => g.game.league)).size).toBe(7);
    expect(games.every((g) => Date.parse(g.game.startsAt) > NOW.getTime())).toBe(true);
    expect(await provider.listGames()).toEqual(games);
  });
  it("keeps the same numbers on different days", async () => {
    const later = createSampleProvider(() => new Date("2026-08-01T23:59:00Z"));
    expect((await later.getGame("nba-2"))!.odds).toEqual((await provider.getGame("nba-2"))!.odds);
  });
  it("has valid prices, a positive margin and coherent estimates for every game", async () => {
    for (const d of await provider.listGames()) {
      for (const key of ["moneyline", "spread", "total"] as const) {
        for (const quote of gameMarket(d.odds, key)) expect(removeVig(quote.a, quote.b).margin).toBeGreaterThan(0);
      }
      const p = projectDetail(d)!;
      for (const e of [p.homeWin, homeCover(p, d.odds[0].spread!.homeLine), overTotal(p, d.odds[0].total!.line)]) {
        expect(e.lo).toBeGreaterThan(0);
        expect(e.p).toBeGreaterThanOrEqual(e.lo);
        expect(e.p).toBeLessThanOrEqual(e.hi);
        expect(e.hi).toBeLessThan(1);
      }
    }
  });
  it("has unique, coherent props", async () => {
    const props = await provider.listProps();
    expect(new Set(props.map((p) => p.id)).size).toBe(props.length);
    const names = new Map(props.map((p) => [p.player.id, p.player.name]));
    expect(new Set(names.values()).size).toBe(names.size);
    for (const p of props) {
      for (const quote of propMarket(p.odds)) expect(removeVig(quote.a, quote.b).margin, p.id).toBeGreaterThan(0);
      const line = consensus(propMarket(p.odds))!.line!;
      expect(line).toBeGreaterThan(0);
      const m = projectProp(p.kind, p.log)!;
      const e = m.over(line);
      expect(e.lo).toBeLessThanOrEqual(e.p);
      expect(e.p).toBeLessThanOrEqual(e.hi);
      expect(m.over(line + 1).p).toBeLessThan(e.p);
      expect(m.range.lo).toBeLessThanOrEqual(m.mean);
      expect(m.range.hi).toBeGreaterThanOrEqual(m.mean);
    }
    expect((await provider.listProps({ gameId: "mlb-1" })).every((p) => p.game.id === "mlb-1")).toBe(true);
    expect(await provider.getProp("nope")).toBeNull();
  });
  it("never falls back to sample data for an unknown provider", () => {
    expect(resolveProvider(undefined).info.isSimulated).toBe(true);
    expect(resolveProvider("live").info.isSimulated).toBe(false);
    expect(() => resolveProvider("typo")).toThrow(/Unknown DATA_PROVIDER/);
    expect(() => resolveProvider("toString")).toThrow();
  });
});

describe("hit rate", () => {
  it("excludes pushes", () => {
    const log = [5, 6, 7].map((value) => ({ date: "", opponent: "", isHome: true, value }));
    expect(hitRate("x", log, 6)).toMatchObject({ overs: 1, pushes: 1, rate: 0.5 });
    expect(hitRate("x", log.slice(1, 2), 6).rate).toBeNull();
  });
});

describe("bet tracking", () => {
  it("computes profit and summary figures", () => {
    const bets = [
      bet({ id: "a", result: "won", settledAt: "2026-01-03T00:00:00Z", closingOdds: -120 }),
      bet({ id: "b", result: "lost", stake: 20, settledAt: "2026-01-02T00:00:00Z" }),
      bet({ id: "c", result: "push", stake: 5 }),
      bet({ id: "d", stake: 7 }),
    ];
    expect(bets.map(betProfit)).toEqual([10, -20, 0, 0]);
    const s = summarize(bets);
    expect(s).toMatchObject({ won: 1, lost: 1, push: 1, pending: 1, staked: 36, profit: -10, openStake: 7, winRate: 0.5 });
    expect(s.roi).toBeCloseTo(-10 / 36);
    expect(profitHistory(bets).map((p) => p.total)).toEqual([0, -20, -10]);
  });
  it("never counts a bonus bet as money lost or spent", () => {
    const [cash, lost, won] = [bet({ id: "a", result: "lost", stake: 20 }), bet({ id: "b", result: "lost", stake: 50, isBonus: true }), bet({ id: "c", result: "won", odds: 200, stake: 50, isBonus: true })];
    expect([cash, lost, won].map(betProfit)).toEqual([-20, 0, 100]);
    expect(summarize([cash, lost, won, bet({ id: "d", stake: 30, isBonus: true })])).toMatchObject({ won: 1, lost: 2, staked: 20, profit: 80, openStake: 0, roi: -1, bonus: 2 });
    expect(summarize([won])).toMatchObject({ profit: 100, roi: null });
    expect(groupSummaries([won], (b) => b.book)).toHaveLength(1);
    const at = new Date(cash.placedAt);
    expect(staked([cash, lost, won], "month", at)).toBe(20);
    expect(weekRecap([lost], periodStart("week", at), at.getTime()).placed).toEqual({ bets: 1, stake: 0 });
    expect(mirrorBets([cash, lost, won])).toEqual([cash]);
    expect(betCard(lost, true).note).toBe("$0.00 on a $50.00 bonus bet");
    expect(isRepeat(cash, { ...cash, id: "z" }) && !isRepeat(cash, { ...cash, id: "z", isBonus: true })).toBe(true);
    // Saved, synced and restored like any other bet.
    expect(parseBets(JSON.stringify([lost]))[0].isBonus).toBe(true);
    expect(isBet({ ...lost, isBonus: "yes" })).toBe(false);
    expect(betsToCsv([lost]).split("\n")[1]).toMatch(/,yes$/);
  });
  it("handles an empty history", () => {
    expect(summarize([])).toMatchObject({ roi: null, winRate: null, profit: 0 });
  });
  it("drops malformed stored bets", () => {
    expect(parseBets("{bad")).toEqual([]);
    expect(parseBets(JSON.stringify([bet({}), { id: "x" }, bet({ odds: 50 }), bet({ stake: -1 })]))).toHaveLength(1);
    expect(sampleBets(NOW).every(isBet)).toBe(true);
    expect(sampleBets(NOW).every((b) => b.fromSampleData)).toBe(true);
  });
  it("escapes CSV text", () => {
    const csv = betsToCsv([bet({ selection: 'Over "9", x', event: "=HYPERLINK()" })]);
    expect(csv).toContain('"Over ""9"", x"');
    expect(csv).toContain("'=HYPERLINK()");
  });
  it("round-trips a tracking link and rejects bad ones", () => {
    const d = { league: "nba" as const, event: "A @ B", market: "Total" as const, selection: "Over 220.5", book: "Q&A", odds: 105, fromSampleData: true };
    expect(parseDraft(new URL(trackHref(d), "http://x").searchParams)).toEqual(d);
    expect(parseDraft(new URLSearchParams("track=1&league=nba&market=Total&odds=5"))).toBeNull();
  });
});
