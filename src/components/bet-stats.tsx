import { useState } from "react";
import { summarize, type groupSummaries } from "@/lib/bets";
import { money, pct, signed } from "@/lib/format";
import { summarizeClosing } from "@/lib/closing";
import type { Bet } from "@/lib/types";
import { Stat } from "./ui";

export function BetStats({ bets }: { bets: Bet[] }) {
  const s = summarize(bets);
  const tone = (x: number | null) => (x === null || x === 0 ? undefined : x > 0 ? ("gain" as const) : ("loss" as const));
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Profit" value={money(s.profit, true)} tone={tone(s.profit)} detail={`${money(s.staked)} settled`} />
      <Stat label="Return on stakes" value={s.roi === null ? "–" : signed(s.roi * 100, 1, "%")} tone={tone(s.roi)} detail={s.bonus ? "Profit per dollar bet, not counting bonus bets" : "Profit per dollar bet"} />
      <Stat label="Win rate" value={s.winRate === null ? "–" : pct(s.winRate, 1)} detail={s.breakEven === null ? "No settled bets yet" : `80% range ${pct(s.winRateRange.lo)}–${pct(s.winRateRange.hi)}; ${pct(s.breakEven, 1)} breaks even`} />
      <Stat label="Record" value={`${s.won}-${s.lost}${s.push ? `-${s.push}` : ""}`} detail={`${s.pending} open, ${money(s.openStake)} at stake`} />
    </div>
  );
}

/** Whether the person tends to get better prices than the market ends on. */
export function ClosingCard({ bets }: { bets: Bet[] }) {
  const [now] = useState(() => Date.now());
  const s = summarizeClosing(bets, now);
  if (!s) return null;
  return (
    <section aria-label="Price against closing" className="card mt-3 p-4">
      <h2 className="text-sm text-muted">Did you get a good price?</h2>
      <p className="mt-1 text-lg font-semibold">Better than closing on {s.better} of {s.bets} {s.bets === 1 ? "bet" : "bets"}</p>
      <p className="mt-1 text-sm text-muted">Average edge <span className={`font-medium tabular-nums ${s.average > 0 ? "text-gain" : s.average < 0 ? "text-loss" : ""}`}>{signed(s.average * 100, 1, " pts")}</span>. {s.bets < 50 ? "Look for a pattern after about 50 bets." : "Staying above zero is a good sign, but it doesn't guarantee profit."}</p>
    </section>
  );
}

export function Breakdown({ title, rows }: { title: string; rows: ReturnType<typeof groupSummaries> }) {
  return (
    <div role="region" aria-label={title} tabIndex={0} className="card overflow-x-auto">
      <table className="w-full">
        <thead><tr className="border-b border-line"><th scope="col" className="th">{title}</th><th scope="col" className="th text-right">Record</th><th scope="col" className="th text-right">Profit</th><th scope="col" className="th text-right">Return</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line last:border-0">
              <th scope="row" className="td text-left font-medium">{r.key}</th>
              <td className="td text-right tabular-nums">{r.won}-{r.lost}{r.push ? `-${r.push}` : ""}</td>
              <td className={`td text-right tabular-nums ${r.profit > 0 ? "text-gain" : r.profit < 0 ? "text-loss" : ""}`}>{money(r.profit, true)}</td>
              <td className="td text-right tabular-nums">{r.roi === null ? "–" : signed(r.roi * 100, 1, "%")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
