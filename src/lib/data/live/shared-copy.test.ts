import { expect, it } from "vitest";
import { withFixedSource } from "./shared-copy";

it("names saved copies the same however the function was compiled", async () => {
  const [a, b] = [withFixedSource(async (x: number) => x + 1), withFixedSource(async (longer: number) => { return longer + 1; })];
  expect(a.toString()).toBe(b.toString());
  expect([await a(1), await b(1)]).toEqual([2, 2]);
});
