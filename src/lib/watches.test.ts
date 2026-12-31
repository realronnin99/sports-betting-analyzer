import { describe, expect, it } from "vitest";
import { addTo, MAX_WATCHES, pays, targetsFor, type Watch } from "./watches";

const now = Date.parse("2026-12-31T12:00:00Z");
const watch = (id: string, over: Partial<Watch> = {}): Watch => ({ id, league: "nba", event: "BOS @ NYK", market: "Moneyline", selection: "NYK", startsAt: "2026-12-31T23:00:00Z", target: 120, ...over });

describe("price alerts", () => {
  it("knows which odds pay more, across the jump from -100 to +100", () => {
    expect([pays(120, 120), pays(125, 120), pays(-105, 100), pays(100, -105), pays(-110, -105), pays(100, -100)]).toEqual([true, true, false, true, false, true]);
  });
  it("suggests better odds that are always valid", () => {
    expect(targetsFor(-110)).toEqual([-105, 100, 110]);
    expect(targetsFor(115)).toEqual([120, 125, 135]);
    expect(targetsFor(-539)).toEqual([-520, -500, -460]);
    for (let odds = -3000; odds <= 3000; odds++) {
      if (Math.abs(odds) < 100) continue;
      for (const t of targetsFor(odds)) if (Math.abs(t) < 100 || pays(odds, t)) throw new Error(`${odds} suggested ${t}`);
    }
  });
  it("replaces an alert on the same bet, drops started games, and has a limit", () => {
    const old = [watch("a"), watch("b", { selection: "BOS" }), watch("c", { event: "LAL @ DEN", startsAt: "2026-12-31T11:00:00Z" })];
    expect(addTo(old, watch("d", { target: 130 }), now)?.map((w) => w.id)).toEqual(["d", "b"]);
    const full = Array.from({ length: MAX_WATCHES }, (_, i) => watch(`f${i}`, { event: `G${i}` }));
    expect(addTo(full, watch("x"), now)).toBeNull();
    expect(addTo(full, watch("x", { event: "G3" }), now)).toHaveLength(MAX_WATCHES);
  });
});
