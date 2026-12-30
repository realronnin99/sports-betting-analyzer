"use client";

import { useMemo } from "react";
import { useBets } from "@/lib/bet-store";
import { profitHistory } from "@/lib/bets";
import { sampleBets } from "@/lib/data/sample/bets";
import { BetStats } from "./bet-stats";
import { LimitCard } from "./limit-card";
import { ProfitChart } from "./profit-chart";
import { MoreLink } from "./ui";

export function DashboardPerformance() {
  const own = useBets();
  const isSample = own !== null && own.length === 0;
  const bets = useMemo(() => (own === null ? null : own.length ? own : sampleBets(new Date())), [own]);
  if (!bets) return <div className="card h-64 animate-pulse" role="status"><span className="sr-only">Loading</span></div>;
  const points = profitHistory(bets);
  return (
    <section>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{isSample ? "Example performance" : "Your performance"}</h2>
          {isSample ? <p className="mt-0.5 text-sm text-muted">Invented bets that show how tracking looks. Add your own to replace them.</p> : null}
        </div>
        <MoreLink href="/bets">{isSample ? "Track a bet" : "All bets"}</MoreLink>
      </div>
      <BetStats bets={bets} />
      {isSample ? null : <LimitCard compact />}
      {points.length ? (
        <div className="card mt-3 p-4"><h3 className="mb-2 text-sm font-medium">Running profit{isSample ? " (example)" : ""}</h3><ProfitChart points={points} /></div>
      ) : null}
    </section>
  );
}
