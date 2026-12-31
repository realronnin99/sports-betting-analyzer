import { describe, expect, it } from "vitest";
import { shortName } from "./data/live/teams";
import { isTeam } from "./names";

describe("college names", () => {
  it.each([["Florida Gators", "Florida"], ["Florida", "Florida Gators"], ["USC", "USC Trojans"], ["Ole Miss", "Ole Miss"], ["Ohio St", "Ohio State Buckeyes"]])("%s is %s", (text, full) => {
    expect(isTeam("ncaaf", text, full)).toBe(true);
  });
  it.each([["Florida", "Florida State"], ["Georgia", "Georgia Tech Yellow Jackets"], ["Miami", "Miami (OH) RedHawks"], ["USC", "USC Upstate Spartans"], ["Texas Longhorns", "Texas A&M"]])("%s isn't %s", (text, full) => {
    expect(isTeam("ncaaf", text, full)).toBe(false);
  });
  it("keeps whole a school written without its mascot", () => {
    expect(["Ole Miss", "Ole Miss Rebels", "North Carolina", "USC"].map((n) => shortName("ncaaf", n))).toEqual(["Ole Miss", "Ole Miss", "North Carolina", "USC"]);
  });
});
