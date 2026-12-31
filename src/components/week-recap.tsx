"use client";

import { ChevronLeft, ChevronRight, Share } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useBets, useLimit } from "@/lib/bet-store";
import { betProfit } from "@/lib/bets";
import { money, signed } from "@/lib/format";
import { periodStart } from "@/lib/limits";
import { formatAmerican } from "@/lib/odds";
import { defaultWeek, firstWeek, parseWeek, shiftWeek, weekLabel, weekParam, weekRecap } from "@/lib/recap";
import type { Bet } from "@/lib/types";
import { useUpkeep, type Upkeep } from "@/lib/use-upkeep";
import { BarChart } from "./bar-chart";
import { Breakdown } from "./bet-stats";
import { ShareDialog } from "./share-dialog";
import { Empty, Loading, MoreLink, Section, Stat } from "./ui";

export const recordText = (s: { won: number; lost: number; push: number }) => `${s.won}-${s.lost}${s.push ? `-${s.push}` : ""}`;
const toneOf = (x: number) => (x > 0 ? "text-gain" : x < 0 ? "text-loss" : "");

function Arrow({ to, label, children }: { to: Date | null; label: string; children: React.ReactNode }) {
  const style = "flex size-11 items-center justify-center rounded-xl border border-line";
  return to
    ? <Link href={`/bets/recap?week=${weekParam(to)}`} replace scroll={false} aria-label={label} className={`${style} bg-card hover:border-muted`}>{children}</Link>
    : <span aria-hidden="true" className={`${style} opacity-30`}>{children}</span>;
}

function Highlight({ title, bet }: { title: string; bet: Bet }) {
  const profit = betProfit(bet);
  return (
    <div className="card flex items-start justify-between gap-4 p-4">
      <div className="min-w-0">
        <h3 className="text-sm text-muted">{title}</h3>
        <p className="mt-1 font-medium break-words">{bet.selection} <span className="tabular-nums">{formatAmerican(bet.odds)}</span></p>
        <p className="mt-0.5 text-xs text-muted">{bet.event}</p>
      </div>
      <p className={`shrink-0 text-lg font-semibold tabular-nums ${toneOf(profit)}`}>{money(profit, true)}</p>
    </div>
  );
}

export function WeekRecap({ settle, prices }: Upkeep) {
  const bets = useBets();
  const limit = useLimit();
  const asked = useSearchParams().get("week");
  const [now] = useState(() => new Date());
  // Holds the bets themselves: a new list on each redraw would restart the picture.
  const [sharing, setSharing] = useState<Bet[] | null>(null);
  const [message, setMessage] = useState("");
  useUpkeep({ settle, prices }, bets, setMessage);
  if (!bets) return <Loading />;

  const thisWeek = periodStart("week", now);
  const monday = parseWeek(asked, now) ?? defaultWeek(bets, now);
  const isCurrent = monday.getTime() === thisWeek.getTime();
  const first = firstWeek(bets);
  const { settled, summary: s, days, bestBet, worstBet, markets, closing, placed } = weekRecap(bets, monday, now.getTime());
  const before = weekRecap(bets, shiftWeek(monday, -1), now.getTime()).summary;
  const hadBefore = before.won + before.lost + before.push > 0;
  const weekly = limit && limit.amount > 0 && limit.period === "week" ? limit.amount : null;

  return (
    <>
      <p role="status" className="text-sm text-accent empty:hidden [&:not(:empty)]:mb-4">{message}</p>
      <nav aria-label="Week" className="mb-4 flex items-center justify-between gap-3">
        <Arrow to={first && monday > first ? shiftWeek(monday, -1) : null} label="Earlier week"><ChevronLeft className="size-5" aria-hidden="true" /></Arrow>
        <h2 className="text-center font-semibold">{weekLabel(monday)}{isCurrent ? <span className="block text-xs font-normal text-muted">This week so far</span> : null}</h2>
        <Arrow to={isCurrent ? null : shiftWeek(monday, 1)} label="Later week"><ChevronRight className="size-5" aria-hidden="true" /></Arrow>
      </nav>

      {settled.length ? (
        <>
          <div className="card enter p-5">
            <div className="flex items-start justify-between gap-4">
              <p className="text-sm text-muted">Profit</p>
              <button type="button" className="btn -my-1" onClick={() => setSharing(settled)}><Share className="size-4" aria-hidden="true" />Share</button>
            </div>
            <p className={`mt-1 text-5xl font-bold tracking-tight tabular-nums ${toneOf(s.profit)}`}>{money(s.profit, true)}</p>
            <p className="mt-2 text-sm text-muted">{recordText(s)} record, {s.roi === null ? "all bonus bets" : `${signed(s.roi * 100, 1, "%")} return on ${money(s.staked)}`}</p>
            {hadBefore ? <p className="mt-1 text-sm text-muted">The week before: {recordText(before)}, {money(before.profit, true)}</p> : null}
            <div className="mt-4">
              <h3 className="sr-only">Profit by day</h3>
              <BarChart title="Profit by day" valueLabel="Profit" rowLabel="Day" format={(x) => money(x, true)} axisFormat={(x) => `${x < 0 ? "−" : ""}$${Math.abs(x).toLocaleString("en-US")}`}
                bars={days.map((d) => ({ label: d.date.toLocaleDateString("en-US", { weekday: "short" }), value: d.profit, detail: `${d.date.toLocaleDateString("en-US", { weekday: "long" })}, ${d.bets} ${d.bets === 1 ? "bet" : "bets"}` }))} />
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Stat label="Money bet" value={money(placed.stake)} tone={weekly !== null && placed.stake > weekly ? "loss" : undefined}
              detail={`${placed.bets} ${placed.bets === 1 ? "bet" : "bets"} placed${weekly !== null ? `, ${money(weekly)} limit` : ""}`} />
            <Stat label="Beat the closing price" value={closing ? `${closing.better} of ${closing.bets}` : "–"}
              detail={closing ? `Average edge ${signed(closing.average * 100, 1, " pts")}` : "No closing prices for these bets"} />
          </div>
          {bestBet || worstBet ? (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {bestBet ? <Highlight title="Biggest win" bet={bestBet} /> : null}
              {worstBet ? <Highlight title="Biggest loss" bet={worstBet} /> : null}
            </div>
          ) : null}
          <Section title="By bet type" note="One week is mostly luck, good or bad. Don't change your stakes because of it.">
            <Breakdown title="Bet type" rows={markets} />
          </Section>
        </>
      ) : (
        <Empty title={isCurrent ? "Nothing has settled yet this week" : "No settled bets this week"}>
          {placed.bets ? `You placed ${placed.bets} ${placed.bets === 1 ? "bet" : "bets"} for ${money(placed.stake)}. Results show here once they're in.` : "Taking a week off is fine."}
        </Empty>
      )}
      {sharing ? <ShareDialog bet={null} bets={sharing} week={weekLabel(monday)} onClose={() => setSharing(null)} /> : null}
    </>
  );
}

/** One line about last week, shown when something settled in it. */
export function LastWeek({ bets }: { bets: Bet[] }) {
  const [now] = useState(() => new Date());
  const monday = shiftWeek(periodStart("week", now), -1);
  const { settled, summary: s } = weekRecap(bets, monday, now.getTime());
  if (!settled.length) return null;
  return (
    <div className="card mt-3 flex min-h-[3.25rem] items-center justify-between gap-4 px-4 py-1">
      <p className="text-sm">Last week: <strong className="tabular-nums">{recordText(s)}</strong>, <strong className={`tabular-nums ${toneOf(s.profit)}`}>{money(s.profit, true)}</strong></p>
      <MoreLink href={`/bets/recap?week=${weekParam(monday)}`}>See recap</MoreLink>
    </div>
  );
}
