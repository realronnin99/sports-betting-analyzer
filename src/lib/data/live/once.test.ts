import { describe, expect, it, vi } from "vitest";
import { canSpareGames } from "./budget";
import { once } from "./once";

describe("sharing requests", () => {
  it("pays once for visitors who arrive together, then again later", async () => {
    const task = vi.fn(async () => 1);
    expect(await Promise.all([once("a", task), once("a", task), once("b", task)])).toEqual([1, 1, 1]);
    expect(task).toHaveBeenCalledTimes(2);
    await once("a", task);
    expect(task).toHaveBeenCalledTimes(3);
  });
  it("recovers after a failure", async () => {
    await expect(once("c", async () => { throw new Error("down"); })).rejects.toThrow("down");
    expect(await once("c", async () => 2)).toBe(2);
  });
  it("pauses player lookups when the month is running short", () => {
    expect(canSpareGames(2500, 12, new Date("2026-12-01T12:00:00Z"))).toBe(true);
    expect(canSpareGames(1800, 12, new Date("2026-12-01T12:00:00Z"))).toBe(false);
    expect(canSpareGames(70, 12, new Date("2026-12-31T12:00:00Z"))).toBe(true);
    expect(canSpareGames(69, 12, new Date("2026-12-31T12:00:00Z"))).toBe(false);
  });
});
