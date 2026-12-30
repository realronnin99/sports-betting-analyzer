"use client";

import { Check, Clock, Minus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { betProfit } from "@/lib/bets";
import { money, pct, signed } from "@/lib/format";
import { formatAmerican } from "@/lib/odds";
import type { Bet } from "@/lib/types";
import { useSettle } from "@/lib/use-settle";
import { isUngraded, RECORD_STAKE, summarizeRecord, type ValuePick } from "@/lib/value";
import { saveGrades, saveNewPicks, useValueRecord } from "@/lib/value-store";
import { LocalTime } from "./local-time";
import { Empty, LeagueTag, Loading, MoreLink, Stat } from "./ui";

const tone = (x: number) => (x > 0 ? "text-gain" : x < 0 ? "text-loss" : "");
const wins = (s: { won: number; lost: number; push: number }) => `${s.won}-${s.lost}${s.push ? `-${s.push}` : ""}`;

/** Saves today's picks the first time they're seen, and shows how earlier ones did. */
export function ValueRecordStrip({ picks, canGrade }: { picks: ValuePick[]; canGrade: boolean }) {
  const record = useValueRecord();
  const [now] = useState(() => Date.now());
  useEffect(() => saveNewPicks(picks), [picks]);
  useSettle(canGrade, record, saveGrades);
  if (!record) return null;
  const s = summarizeRecord(record, now);
  const settled = s.won + s.lost + s.push;
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line bg-raised/40 px-4 py-1.5">
      <p className="text-sm text-muted">
        {settled ? (
          <>Record so far <span className="font-semibold text-ink tabular-nums">{wins(s)}</span>, <span className={`font-semibold tabular-nums ${tone(s.profit)}`}>{money(s.profit, true)}</span> at {money(RECORD_STAKE).replace(".00", "")} a pick</>
        ) : record.length ? "Picks are being tracked. Results appear the day after each game." : "Every pick shown here gets tracked, win or lose."}
      </p>
      <MoreLink href="/value">Full record</MoreLink>
    </div>
  );
}

const RESULT = {
  won: { label: "Won", icon: Check, style: "text-gain" },
  lost: { label: "Lost", icon: X, style: "text-loss" },
  push: { label: "Push", icon: Minus, style: "text-muted" },
} as const;

function Row({ pick, now }: { pick: Bet; now: number }) {
  const { label, icon: Icon, style } = pick.result !== "pending" ? RESULT[pick.result] : { label: isUngraded(pick, now) ? "Not graded" : "Waiting", icon: Clock, style: "text-muted" };
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium">{pick.selection}{pick.market === "Moneyline" ? " to win" : ""} <span className="tabular-nums">{formatAmerican(pick.odds)}</span></p>
        <p className="mt-1 text-xs leading-relaxed text-muted"><LeagueTag league={pick.league} /> {pick.event} · {pick.book} · <LocalTime iso={pick.startsAt ?? pick.placedAt} /></p>
      </div>
      <div className="shrink-0 text-right">
        <p className={`flex items-center justify-end gap-1 text-sm font-medium ${style}`}><Icon className="size-4" aria-hidden="true" />{label}</p>
        {pick.result === "pending" ? null : <p className="mt-0.5 text-sm text-muted tabular-nums">{money(betProfit(pick), true)}</p>}
      </div>
    </li>
  );
}

export function ValueHistory({ canGrade }: { canGrade: boolean }) {
  const record = useValueRecord();
  const [now] = useState(() => Date.now());
  useSettle(canGrade, record, saveGrades);
  if (!record) return <Loading />;
  if (!record.length) {
    return <Empty title="No picks tracked yet">{canGrade ? "Picks are saved when they appear on your dashboard. Results follow the day after each game." : "The record needs real prices and results, so it stays empty for now."}</Empty>;
  }
  const s = summarizeRecord(record, now);
  const decided = s.won + s.lost;
  const shown = [...record].sort((x, y) => (y.startsAt ?? "").localeCompare(x.startsAt ?? ""));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Record" value={wins(s)} detail={[`${s.waiting} waiting`, s.ungraded ? `${s.ungraded} not graded` : ""].filter(Boolean).join(", ")} />
        <Stat label="Profit" value={money(s.profit, true)} tone={s.profit > 0 ? "gain" : s.profit < 0 ? "loss" : undefined} detail={`If you'd bet ${money(RECORD_STAKE)} on each`} />
        <Stat label="Return" value={s.roi === null ? "–" : signed(s.roi * 100, 1, "%")} detail="Profit per dollar bet" />
        <Stat label="Win rate" value={s.winRate === null ? "–" : pct(s.winRate, 1)} detail={s.breakEven === null ? "No results yet" : `Needs ${pct(s.breakEven, 1)} to break even`} />
      </div>
      <p className="mt-3 text-sm text-muted">{decided < 200 ? `With ${decided} ${decided === 1 ? "result" : "results"}, this is mostly luck so far. It takes several hundred picks to tell skill from chance.` : "Past results don't predict the next pick."}</p>
      <h2 className="mt-8 mb-3 text-lg font-semibold">Every pick</h2>
      <ul className="card divide-y divide-line overflow-hidden">{shown.map((p) => <Row key={p.id} pick={p} now={now} />)}</ul>
    </>
  );
}
