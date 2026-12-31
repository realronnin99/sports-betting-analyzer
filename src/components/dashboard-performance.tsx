"use client";

import { useState } from "react";
import { useBets } from "@/lib/bet-store";
import { profitHistory, summarize } from "@/lib/bets";
import { money, pct, signed } from "@/lib/format";
import { useUpkeep, type Upkeep } from "@/lib/use-upkeep";
import { LimitCard } from "./limit-card";
import { OpenBets } from "./open-bets";
import { ProfitChart } from "./profit-chart";
import { MoreLink, Stat } from "./ui";
import { LastWeek } from "./week-recap";

/** Open bets until one has settled, then the full picture. */
export function DashboardPerformance({ settle, prices }: Upkeep) {
  const bets = useBets();
  const [message, setMessage] = useState("");
  useUpkeep({ settle, prices }, bets, setMessage);
  if (!bets) return <div className="card h-[4.5rem] animate-pulse" role="status"><span className="sr-only">Loading</span></div>;
  const s = summarize(bets);
  const status = <p role="status" className="text-sm text-accent empty:hidden [&:not(:empty)]:mb-3">{message}</p>;
  if (!s.won && !s.lost && !s.push) {
    return (
      <section className="enter" aria-label="Your bets">
        {status}
        {s.pending ? <OpenBets bets={bets} stake={s.openStake} /> : (
          <div className="card flex min-h-[4.5rem] items-center justify-between gap-4 px-4 py-3">
            <div>
              <h2 className="font-semibold">Track your first bet</h2>
              <p className="mt-0.5 text-sm text-muted">See your real profit and win rate here.</p>
            </div>
            <MoreLink href="/bets">Add a bet</MoreLink>
          </div>
        )}
        <LimitCard compact />
      </section>
    );
  }
  return (
    <section className="enter">
      {status}
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 className="text-lg font-semibold">Your performance</h2>
        <MoreLink href="/bets">All bets</MoreLink>
      </div>
      <div className="card p-5">
        <p className="text-sm text-muted">Profit</p>
        <p className={`mt-1 text-5xl font-bold tracking-tight tabular-nums ${s.profit > 0 ? "text-gain" : s.profit < 0 ? "text-loss" : ""}`}>{money(s.profit, true)}</p>
        <p className="mt-2 text-sm text-muted">{s.roi === null ? "From bonus bets" : `${signed(s.roi * 100, 1, "%")} return on ${money(s.staked)} settled`}</p>
        <div className="mt-4"><h3 className="sr-only">Running profit</h3><ProfitChart points={profitHistory(bets)} /></div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Win rate" value={s.winRate === null ? "–" : pct(s.winRate, 1)} detail={s.breakEven === null ? "Only pushes so far" : `80% range ${pct(s.winRateRange.lo)}–${pct(s.winRateRange.hi)}; ${pct(s.breakEven, 1)} breaks even`} />
        <Stat label="Record" value={`${s.won}-${s.lost}${s.push ? `-${s.push}` : ""}`} detail={`${s.pending} open, ${money(s.openStake)} at stake`} />
      </div>
      <LastWeek bets={bets} />
      <div className="mt-3"><OpenBets bets={bets} stake={s.openStake} /></div>
      <LimitCard compact />
    </section>
  );
}
