import { betProfit } from "./bets";
import { money } from "./format";
import type { Bet } from "./types";

export interface Win {
  title: string;
  amount: string;
}

const listeners = new Set<(win: Win) => void>();
export function onWin(listener: (win: Win) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** What to show for bets that just settled, or null when none of them won. */
export function describeWins(settled: Bet[]): Win | null {
  const won = settled.filter((b) => b.result === "won");
  if (!won.length) return null;
  return { title: won.length === 1 ? `${won[0].selection} won` : `${won.length} bets won`, amount: money(won.reduce((sum, b) => sum + betProfit(b), 0), true) };
}

/** Call with bets once their results are saved. */
export function announceWins(settled: Bet[]) {
  const win = describeWins(settled);
  if (win) listeners.forEach((l) => l(win));
}
