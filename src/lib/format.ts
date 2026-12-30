export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;

/** An estimated chance. Rounding must never make an estimate look certain. */
export const chance = (p: number) => (p > 0.99 ? ">99%" : p < 0.01 ? "<1%" : pct(p));

export function signed(x: number, digits = 1, suffix = ""): string {
  const v = Number(x.toFixed(digits));
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}${suffix}`;
}

export function money(x: number, withSign = false): string {
  const body = Math.abs(x).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const sign = x < 0 ? "−" : withSign && x > 0 ? "+" : "";
  return sign + body;
}

/** Date-only label in UTC, for game days, so server and browser always agree. */
export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Date-only label in the person's own time zone, for their bets. Browser only: the server doesn't know the zone. */
export const localDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
