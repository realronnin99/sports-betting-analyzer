import { describe, expect, it } from "vitest";
import { bestPriceMove, chanceMove, priceMove } from "./moves";

const q = (a: number, b: number, line?: number, bookId = "x") => ({ bookId, bookName: bookId, a, b, line });
const dir = (...args: Parameters<typeof priceMove>) => priceMove(...args)?.direction;

describe("price moves", () => {
  it("points up when a price pays more", () => {
    expect(priceMove(q(-120, 105), q(-110, -105), "a", "moneyline")).toEqual({ direction: "down", was: { line: undefined, price: -110 } });
    expect(dir(q(-120, 105), q(-110, -105), "b", "moneyline")).toBe("up");
    expect(dir(q(-100, 100), q(100, -100), "a", "moneyline")).toBeUndefined();
    expect(dir(q(-110, -110), undefined, "a", "moneyline")).toBeUndefined();
  });
  it("points up for more points on a spread, on either side", () => {
    expect(dir(q(-110, -110, -2.5), q(-110, -110, -3), "a", "spread")).toBe("up");
    expect(dir(q(-110, -110, -2.5), q(-110, -110, -3), "b", "spread")).toBe("down");
  });
  it("points up for a lower total on overs and a higher one on unders", () => {
    expect(dir(q(-110, -110, 48), q(-110, -110, 47), "a", "total")).toBe("down");
    expect(dir(q(-110, -110, 48), q(-110, -110, 47), "b", "total")).toBe("up");
  });
  it("takes no side when the line and price disagree", () => {
    expect(dir(q(-125, 105, -2.5), q(-110, -110, -3), "a", "spread")).toBe("mixed");
    expect(dir(q(-105, -115, -2.5), q(-110, -110, -3), "a", "spread")).toBe("up");
  });
  it("compares the best price then and now, at whichever book", () => {
    expect(bestPriceMove([q(150, -170, undefined, "x"), q(160, -180, undefined, "y")], [q(155, -175, undefined, "x")], "a")).toEqual({ direction: "up", was: { line: undefined, price: 155 } });
    expect(bestPriceMove([q(150, -170)], [], "a")).toBeNull();
  });
  it("judges the win chance only by books listed both days", () => {
    const book = (bookId: string, home: number, away: number) => ({ bookId, bookName: bookId, moneyline: { home, away } });
    expect(chanceMove([book("x", -150, 130), book("new", -900, 600)], [book("x", -150, 130)])).toBeNull();
    const m = chanceMove([book("x", -150, 130)], [book("x", -110, -110), book("gone", 500, -700)])!;
    expect(m.was).toBeCloseTo(0.5);
    expect(m.now).toBeCloseTo(0.58, 2);
    expect(chanceMove([book("x", -150, 130)], undefined)).toBeNull();
  });
});
