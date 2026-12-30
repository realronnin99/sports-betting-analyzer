import { isValidAmerican } from "./odds";

/** Reads odds as people type them: "+120", "120", "-110", "EVEN". Null when they can't be American odds. */
export function parseOdds(text: string): number | null {
  const t = text.trim().replace(/[−–—]/, "-");
  if (/^(even|evens|ev)$/i.test(t)) return 100;
  if (!/^[+-]?\d{3,6}$/.test(t)) return null;
  const n = Number(t);
  return isValidAmerican(n) ? n : null;
}

/** Reads a dollar amount as people type it: "25", "$25.50", "1,000". Null when it isn't one. */
export function parseMoney(text: string): number | null {
  const m = /^\$?\s*((?:\d{1,3}(?:,\d{3})+|\d{1,7})?(?:\.\d{1,2})?)$/.exec(text.trim());
  const value = m && /\d/.test(m[1]) ? Number(m[1].replaceAll(",", "")) : NaN;
  return value < 1e7 ? value : null;
}
