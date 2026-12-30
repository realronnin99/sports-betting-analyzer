"use client";

import { useMemo } from "react";
import { useBets } from "@/lib/bet-store";
import { profitHistory, summarize } from "@/lib/bets";
import { money, pct, signed } from "@/lib/format";
import { sampleBets } from "@/lib/data/sample/bets";
import { LimitCard } from "./limit-card";
import { ProfitChart } from "./profit-chart";
import { MoreLink, Stat } from "./ui";

export function DashboardPerformance() {
  const own = useBets();
  const isSample = own !== null && own.length === 0;
  const bets = useMemo(() => (own === null ? null : own.length ? own : sampleBets(new Date())), [own]);
  if (!bets) return <div className="card h-64 animate-pulse" role="status"><span className="sr-only">Loading</span></div>;
  const points = profitHistory(bets);
  const s = summarize(bets);
  return (
    <section className="enter">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{isSample ? "Example performance" : "Your performance"}</h2>
          {isSample ? <p className="mt-0.5 text-sm text-muted">Invented bets that show how tracking looks. Add your own to replace them.</p> : null}
        </div>
        <MoreLink href="/bets">{isSample ? "Track a bet" : "All bets"}</MoreLink>
      </div>
      <div className="card p-5">
        <p className="text-sm text-muted">Profit{isSample ? " (example)" : ""}</p>
        <p className={`mt-1 text-5xl font-bold tracking-tight tabular-nums ${s.profit > 0 ? "text-gain" : s.profit < 0 ? "text-loss" : ""}`}>{money(s.profit, true)}</p>
        <p className="mt-2 text-sm text-muted">{s.roi === null ? "No settled bets yet" : `${signed(s.roi * 100, 1, "%")} return on ${money(s.staked)} settled`}</p>
        {points.length ? <div className="mt-4"><h3 className="sr-only">Running profit</h3><ProfitChart points={points} /></div> : null}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Win rate" value={s.winRate === null ? "–" : pct(s.winRate, 1)} detail={s.breakEven === null ? "No settled bets yet" : `80% range ${pct(s.winRateRange.lo)}–${pct(s.winRateRange.hi)}; ${pct(s.breakEven, 1)} breaks even`} />
        <Stat label="Record" value={`${s.won}-${s.lost}${s.push ? `-${s.push}` : ""}`} detail={`${s.pending} open, ${money(s.openStake)} at stake`} />
      </div>
      {isSample ? null : <LimitCard compact />}
    </section>
  );
}
