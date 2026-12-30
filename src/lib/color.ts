/** A team's primary and secondary colors. */
export type TeamColors = readonly [primary: string, secondary: string];

/** The dark surface team colors are drawn on. */
const CARD = "#111916";

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** The team's own second color when it reads well on the first, else white or black. */
export function inkFor([primary, secondary]: TeamColors): string {
  if (contrast(primary, secondary) >= 4.5) return secondary;
  return contrast(primary, "#ffffff") >= 4.5 ? "#ffffff" : "#000000";
}

function tooSimilar(a: string, b: string): boolean {
  const [x, y] = [channels(a), channels(b)];
  return Math.hypot(...x.map((v, i) => v - y[i])) < 110;
}

/** The same hue, lightened only as far as it takes to show on a dark card. */
function lift(hex: string): string {
  let out = hex;
  for (let t = 0.04; contrast(out, CARD) < 1.7; t += 0.04) {
    out = `#${channels(hex).map((c) => Math.round(c + (255 - c) * t).toString(16).padStart(2, "0")).join("")}`;
  }
  return out;
}

/** Black and near-black have no hue to lift, so a black team shows its other color. */
const isBlack = (hex: string) => Math.max(...channels(hex)) - Math.min(...channels(hex)) < 24 && luminance(hex) < 0.05;

/** One color per side for a shared bar: main team colors, changed only to be visible and to differ. */
export function barColors(away: TeamColors | null, home: TeamColors | null): [string, string] {
  const options = (c: TeamColors | null, fallback: string) => {
    const seen = (c ?? []).filter((x) => !isBlack(x)).map(lift);
    return seen.length ? seen : [fallback];
  };
  const [a, h] = [options(away, "#9aa7a1"), options(home, "#d5ddd9")];
  for (const y of h) for (const x of a) if (!tooSimilar(x, y)) return [x, y];
  return [tooSimilar(h[0], "#54655d") ? "#d5ddd9" : "#54655d", h[0]];
}

/** Fits a badge: "KC" as is, "Michigan State" as "MS", "Alabama" as "ALA". */
export function badgeText(abbr: string): string {
  if (abbr.length <= 4) return abbr.toUpperCase();
  const words = abbr.split(/[\s-]+/).filter((w) => /^[A-Za-z]/.test(w));
  return (words.length > 1 ? words.map((w) => w[0]).join("") : abbr).slice(0, 3).toUpperCase();
}
