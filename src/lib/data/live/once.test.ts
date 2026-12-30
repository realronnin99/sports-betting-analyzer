import { describe, expect, it, vi } from "vitest";
import { canSpareLookup } from "./history";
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
    expect(canSpareLookup(2500, new Date("2026-12-01T12:00:00Z"))).toBe(true);
    expect(canSpareLookup(1800, new Date("2026-12-01T12:00:00Z"))).toBe(false);
    expect(canSpareLookup(70, new Date("2026-12-31T12:00:00Z"))).toBe(true);
    expect(canSpareLookup(69, new Date("2026-12-31T12:00:00Z"))).toBe(false);
  });
});
