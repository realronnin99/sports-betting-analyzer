import { expect, it } from "vitest";
import { dayGroup } from "./days";

const NY = "America/New_York";
const now = Date.parse("2026-12-31T01:00:00Z"); // Wed, Dec 30, 8 PM in New York

it("groups games by the visitor's calendar day, not by hours away", () => {
  expect(dayGroup("2026-12-31T03:30:00Z", now, NY)).toBe("Today"); // 10:30 PM the same evening
  expect(dayGroup("2026-12-31T05:30:00Z", now, NY)).toBe("Tomorrow"); // half past midnight
  expect(dayGroup("2026-12-31T05:30:00Z", now, "America/Los_Angeles")).toBe("Today");
  expect(dayGroup("2027-01-05T18:00:00Z", now, NY)).toBe("This week");
  expect(dayGroup("2027-01-06T18:00:00Z", now, NY)).toBe("Later");
});
it("keeps a game that already started under today", () => {
  expect(dayGroup("2026-12-30T01:00:00Z", now, NY)).toBe("Today");
});
it("isn't thrown off when the clocks change", () => {
  const march = Date.parse("2027-03-14T04:30:00Z"); // Sat, Mar 13, 11:30 PM; clocks jump that night
  expect(dayGroup("2027-03-15T03:30:00Z", march, NY)).toBe("Tomorrow");
  expect(dayGroup("2027-03-15T04:30:00Z", march, NY)).toBe("This week");
});
