import { describe, expect, it } from "vitest";
import { canTail, findShared, parseShared, shareHref } from "./shared-bet";
import type { Bet } from "./types";

const bet: Bet = { id: "secret-id", league: "nba", event: "BOS @ NYK", market: "Player prop", selection: "José Álvarez Over 9.5 “Points” −1", book: "FanDuel", odds: -113, stake: 777, result: "pending", placedAt: "2026-12-30T12:00:00.000Z", startsAt: "2026-12-31T00:00:00.000Z", closingOdds: -120 };
const parlay: Bet = { ...bet, market: "Parlay", selection: "2-leg parlay", event: "2 games", legs: [
  { league: "nfl", market: "Moneyline", selection: "KC", event: "KC @ LAC", result: "won" }, { league: "nba", market: "Total", selection: "Over 221.5", event: "", result: "pending" }] };
const hash = (b: Bet) => shareHref(b)!.split("#")[1];
const raw = (x: unknown) => btoa(JSON.stringify(x));

describe("shared bets", () => {
  it("round-trips a bet without the stake, id or closing price", () => {
    expect(parseShared(hash(bet))).toEqual({ league: "nba", event: bet.event, market: bet.market, selection: bet.selection, book: "FanDuel", odds: -113, startsAt: bet.startsAt });
    const sent = new TextDecoder().decode(Uint8Array.from(atob(hash(bet).replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)));
    expect(sent).not.toMatch(/777|secret|-120/);
  });
  it("keeps a parlay's picks but not how they're doing", () => {
    expect(parseShared(hash(parlay))?.legs).toEqual(parlay.legs!.map((l) => ({ ...l, result: "pending" })));
    expect(shareHref({ ...parlay, legs: Array(21).fill(parlay.legs![0]) })).toBeNull();
  });
  it("marks practice bets", () => expect(parseShared(hash({ ...bet, fromSampleData: true }))?.fromSampleData).toBe(true));
  it("rejects broken or tampered links", () => {
    const ok = [1, "nba", "Total", "A @ B", "Over 5", "", -110, "", 0];
    expect(parseShared(raw(ok))).not.toBeNull();
    const change = (i: number, v: unknown) => raw((ok as unknown[]).with(i, v));
    for (const bad of ["", "#", "%%%", hash(bet).slice(0, -9), "A".repeat(9000), raw(null), raw({}), change(0, 2), change(1, "xfl"), change(1, 5), change(2, "Hack"), change(4, " "), change(4, {}), change(6, "-110"), change(6, 5),
      raw([...ok, []]), raw([...ok.with(2, "Parlay"), [["nba", "Total", "", ""]]]), raw([...ok.with(2, "Parlay"), [null]])]) expect(parseShared(bad)).toBeNull();
    expect(parseShared(change(4, "x".repeat(500)))?.selection).toHaveLength(120);
    expect(parseShared(change(7, "soon"))?.startsAt).toBeUndefined();
  });
  it("finds a link inside a pasted message", () => {
    expect(findShared(`KC -113\nhttps://oddsorbit.app${shareHref(parlay)} lol`)).toMatchObject({ odds: -113, legs: [{ selection: "KC" }, {}] });
    expect(findShared("KC -113 https://oddsorbit.app/tail")).toBeNull();
    expect(findShared("Moneyline KC -113")).toBeNull();
  });
  it("offers only open bets that haven't started", () => {
    const at = Date.parse(bet.startsAt!);
    expect([canTail(bet, at - 1), canTail(bet, at), canTail({ ...bet, result: "won" }, at - 1), canTail({ ...bet, startsAt: undefined }, at)]).toEqual([true, false, false, true]);
  });
});
