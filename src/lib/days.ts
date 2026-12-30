export const DAY_GROUPS = ["Today", "Tomorrow", "This week", "Later"] as const;
export type DayGroup = (typeof DAY_GROUPS)[number];

/** Calendar day in a time zone, as a day number. Leave the zone out for the visitor's own. */
const dayNumber = (at: number, timeZone?: string) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { year: "numeric", month: "numeric", day: "numeric", timeZone }).formatToParts(at).map((p) => [p.type, Number(p.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day) / 86_400_000;
};

export function dayGroup(startsAt: string, now: number, timeZone?: string): DayGroup {
  const days = dayNumber(Date.parse(startsAt), timeZone) - dayNumber(now, timeZone);
  return days <= 0 ? "Today" : days === 1 ? "Tomorrow" : days < 7 ? "This week" : "Later";
}
