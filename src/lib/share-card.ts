import { APP_NAME } from "./brand";
import { betProfit, profitHistory, summarize } from "./bets";
import { money, pct, localDate, signed } from "./format";
import { LEAGUES } from "./leagues";
import { formatAmerican } from "./odds";
import type { Bet, BetResult } from "./types";

export type Tone = "gain" | "loss" | "ink" | "warn";

/** What goes on a picture, before any drawing. */
export interface CardData {
  eyebrow: string;
  title: string;
  /** Smaller text under the title. */
  detail: string;
  legs: { text: string; result: BetResult }[];
  big: { text: string; tone: Tone };
  note: string;
  /** Running profit without amounts, for its shape. */
  line: number[];
  /** Replaces the usual small print for simulated bets. */
  isSample: boolean;
}

const RESULT: Record<BetResult, { text: string; tone: Tone }> = {
  won: { text: "Won", tone: "gain" }, lost: { text: "Lost", tone: "loss" }, push: { text: "Push", tone: "ink" }, pending: { text: "Open", tone: "warn" },
};

/** Amounts stay off unless asked for: a shared picture can't be taken back. */
export function betCard(bet: Bet, showMoney: boolean): CardData {
  const stake = `${money(bet.stake)}${bet.isBonus ? " bonus" : ""}`;
  const amounts = bet.result === "pending" ? `${stake} bet` : `${money(betProfit(bet), true)} on ${bet.isBonus ? `a ${stake} bet` : stake}`;
  return {
    eyebrow: bet.legs ? "Parlay" : `${LEAGUES[bet.league].label} · ${bet.market}`,
    title: `${bet.selection} ${formatAmerican(bet.odds)}`,
    detail: [bet.event, bet.book, localDate(bet.startsAt ?? bet.placedAt)].filter(Boolean).join(" · "),
    legs: (bet.legs ?? []).map((l) => ({ text: l.selection, result: l.result })),
    big: RESULT[bet.result], note: showMoney ? amounts : "", line: [], isSample: Boolean(bet.fromSampleData),
  };
}

export const PERIODS = { month: "This month", all: "All time" } as const;
export type Period = keyof typeof PERIODS;

/** Null when nothing has settled in the period. Bets on simulated prices never count. */
export function resultsCard(bets: Bet[], period: Period, showMoney: boolean, now: Date): CardData | null {
  const settled = bets.filter((b) => {
    if (b.result === "pending" || b.fromSampleData) return false;
    const at = new Date(b.settledAt ?? b.placedAt);
    return period === "all" || (at.getMonth() === now.getMonth() && at.getFullYear() === now.getFullYear());
  });
  return settledCard(settled, period === "all" ? "My results" : now.toLocaleDateString("en-US", { month: "long", year: "numeric" }), showMoney);
}

/** Results of these settled bets under one heading. */
export function settledCard(settled: Bet[], eyebrow: string, showMoney: boolean): CardData | null {
  const s = summarize(settled);
  if (!settled.length || s.roi === null) return null;
  return {
    eyebrow,
    title: `${s.won}-${s.lost}${s.push ? `-${s.push}` : ""} record`,
    detail: [`${settled.length} settled ${settled.length === 1 ? "bet" : "bets"}`, s.winRate === null ? "" : `${pct(s.winRate)} win rate`].filter(Boolean).join(" · "),
    legs: [],
    big: { text: signed(s.roi * 100, 1, "%"), tone: s.roi > 0 ? "gain" : s.roi < 0 ? "loss" : "ink" },
    note: showMoney ? `${money(s.profit, true)} on ${money(s.staked)} bet${s.bonus ? ", plus bonus bets" : ""}` : "Return on everything bet",
    line: [0, ...profitHistory(settled).map((p) => p.total)],
    isSample: false,
  };
}

const [WIDTH, HEIGHT, EDGE] = [1080, 1350, 84];
const MAX_LEGS = 6;

/** Splits text to fit, ending with "…" when it needs more lines than allowed. */
export function wrap(text: string, width: number, maxLines: number, measure: (t: string) => number): string[] {
  const lines: string[] = [];
  const cut = (t: string) => { while (t.length > 1 && measure(`${t}…`) > width) t = t.slice(0, -1); return `${t.trimEnd()}…`; };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && measure(`${last} ${word}`) <= width) lines[lines.length - 1] = `${last} ${word}`;
    else if (lines.length === maxLines) { lines[maxLines - 1] = cut(`${last} ${word}`); return lines; }
    else lines.push(measure(word) > width ? cut(word) : word);
  }
  return lines;
}

/** Draws the card in the person's color theme. Nothing leaves the device. */
export async function drawCard(card: CardData, site: string): Promise<Blob> {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [WIDTH, HEIGHT];
  const g = canvas.getContext("2d")!;
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
  const family = getComputedStyle(document.body).fontFamily;
  const font = (size: number, weight: number) => { g.font = `${weight} ${size}px ${family}`; };
  const write = (text: string, x: number, y: number, size: number, weight: number, fill: string) => { font(size, weight); g.fillStyle = color(fill); g.fillText(text, x, y); };
  /** Returns the y position under the text. */
  const block = (text: string, y: number, size: number, weight: number, fill: string, maxLines: number) => {
    font(size, weight);
    const lines = wrap(text, WIDTH - 2 * EDGE, maxLines, (t) => g.measureText(t).width);
    lines.forEach((l, i) => write(l, EDGE, y + size + i * size * 1.2, size, weight, fill));
    return y + lines.length * size * 1.2;
  };

  g.fillStyle = color("page");
  g.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = g.createRadialGradient(WIDTH / 2, -200, 0, WIDTH / 2, -200, 1100);
  glow.addColorStop(0, color("accent-soft"));
  glow.addColorStop(1, color("page"));
  g.fillStyle = glow;
  g.fillRect(0, 0, WIDTH, HEIGHT);

  // The logo, from the same shapes as components/logo.tsx
  g.save();
  g.translate(EDGE - 17 * 1.25, 78 - 14 * 1.25);
  g.scale(1.25, 1.25);
  g.lineWidth = 7.5;
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = color("accent");
  g.stroke(new Path2D("M66.5 26.5A29 29 0 1 0 76.5 41"));
  g.strokeStyle = color("ink");
  g.stroke(new Path2D("M34 60l11-12.5 9.5 7.5L79 23"));
  g.restore();
  write(APP_NAME, EDGE + 108, 138, 50, 700, "ink");

  let y = block(card.eyebrow, 230, 36, 500, "muted", 1) + 14;
  y = block(card.title, y, card.title.length > 28 ? 68 : 84, 700, "ink", 3) + 22;
  y = block(card.detail, y, 34, 400, "muted", 2) + 30;
  for (const leg of card.legs.slice(0, MAX_LEGS)) {
    const mark = RESULT[leg.result];
    font(32, 600);
    const width = g.measureText(mark.text).width;
    write(mark.text, WIDTH - EDGE - width, y + 34, 32, 600, mark.tone);
    font(34, 500);
    write(wrap(leg.text, WIDTH - 2 * EDGE - width - 40, 1, (t) => g.measureText(t).width)[0] ?? "", EDGE, y + 34, 34, 500, "ink");
    y += 58;
  }
  if (card.legs.length > MAX_LEGS) write(`and ${card.legs.length - MAX_LEGS} more`, EDGE, y + 30, 30, 400, "muted");

  if (card.line.length > 2) {
    const [top, bottom] = [y + 20, 860];
    const [lo, hi] = [Math.min(...card.line), Math.max(...card.line)];
    const at = (v: number) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - top);
    g.lineWidth = 2;
    g.strokeStyle = color("line");
    g.beginPath(); g.moveTo(EDGE, at(0)); g.lineTo(WIDTH - EDGE, at(0)); g.stroke();
    g.lineWidth = 7;
    g.strokeStyle = color("accent");
    g.beginPath();
    card.line.forEach((v, i) => g.lineTo(EDGE + (i / (card.line.length - 1)) * (WIDTH - 2 * EDGE), at(v)));
    g.stroke();
  }

  write(card.big.text, EDGE - 6, 1070, 170, 700, card.big.tone);
  if (card.note) write(card.note, EDGE, 1138, 38, 500, "muted");
  g.fillStyle = color("line");
  g.fillRect(EDGE, 1200, WIDTH - 2 * EDGE, 2);
  write(site, EDGE, 1256, 32, 600, "accent");
  write(card.isSample ? "Simulated prices, not a real bet." : "Tracked by the bettor. Past results don't predict future ones.", EDGE, 1300, 26, 400, card.isSample ? "warn" : "muted");
  // Not toBlob: Chrome runs that when the page is idle, which can take almost seven seconds.
  const data = canvas.toDataURL("image/png").split(",")[1];
  if (!data) throw new Error("No picture");
  return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: "image/png" });
}
