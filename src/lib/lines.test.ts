import { describe, expect, it } from "vitest";
import { fairOver, lineOptions, shiftLine } from "./lines";

const main = { bookId: "a", bookName: "A", line: 6.5, over: -110, under: -110 };

describe("other lines", () => {
  it("lists every line once, lowest first, keeping a book's main price", () => {
    const options = lineOptions({ odds: [main, { ...main, bookId: "b", bookName: "B", line: 7.5 }], alts: [{ bookName: "A", lines: [[5.5, -190, 150], [6.5, 500, null]] }, { bookName: "B", lines: [[5.5, -200, null]] }] });
    expect(options.map((o) => o.line)).toEqual([5.5, 6.5, 7.5]);
    expect(options[0].prices).toEqual([{ book: "A", over: -190, under: 150 }, { book: "B", over: -200, under: null }]);
    expect(options[1].prices).toEqual([{ book: "A", over: -110, under: -110 }]);
  });
  it("only works out a chance from books pricing both sides", () => {
    expect(fairOver([{ book: "A", over: -110, under: -110 }, { book: "B", over: 900, under: null }])).toMatchObject({ over: 0.5, books: 1 });
    expect(fairOver([{ book: "B", over: -200, under: null }])).toBeNull();
  });
  it("moves the number in a selection", () => {
    expect(shiftLine("AJ Dybantsa Over 6.5 Rebounds", -1)).toBe("AJ Dybantsa Over 5.5 Rebounds");
    expect(shiftLine("Under 47", 1)).toBe("Under 48");
    expect(shiftLine("Over 0.5 Assists", -1)).toBeNull();
    for (const s of ["KC -3.5", "Joe Burrow 250+ Passing Yards", "BUF", "Overton 3"]) expect(shiftLine(s, 1)).toBeNull();
  });
});
