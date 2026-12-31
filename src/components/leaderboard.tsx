"use client";

import Link from "next/link";
import { useState } from "react";
import { signed } from "@/lib/format";
import { PERIODS, rankFriends, type FriendRecord, type Period } from "@/lib/friends";
import { Section } from "./ui";

export function Leaderboard({ records, myId }: { records: FriendRecord[]; myId: string | undefined }) {
  const [period, setPeriod] = useState<Period>("week");
  const { ranked, waiting } = rankFriends(records, period);
  return (
    <Section title="Leaderboard" note="Every locked pick counts as 1 unit. A lucky week can put anyone on top, so all time says more.">
      <div role="group" aria-label="Time period" className="mb-3 grid grid-cols-3 rounded-xl border border-line bg-card p-1 sm:max-w-sm">
        {(Object.keys(PERIODS) as Period[]).map((p) => (
          <button key={p} type="button" aria-pressed={p === period} onClick={() => setPeriod(p)} className={`min-h-11 cursor-pointer rounded-lg text-sm font-medium ${p === period ? "bg-accent-soft text-accent" : "text-muted hover:text-ink"}`}>{PERIODS[p]}</button>
        ))}
      </div>
      {ranked.length ? (
        <ol className="card divide-y divide-line overflow-hidden">
          {ranked.map(({ r, rank, tally }) => (
            <li key={r.id} className={`flex items-center gap-3 px-4 py-2 ${r.id === myId ? "bg-accent-soft" : ""}`}>
              <span className="w-6 shrink-0 text-center text-lg font-semibold tabular-nums"><span className="sr-only">Rank </span>{rank}</span>
              <Link href={`/record/${r.id}`} className="flex min-h-11 min-w-0 flex-1 items-center font-medium hover:text-accent"><span className="min-w-0 break-words">{r.name}{r.id === myId ? " (you)" : ""}</span></Link>
              <span className="shrink-0 text-right tabular-nums"><span className={`block text-sm font-semibold ${tally.profit > 0 ? "text-gain" : tally.profit < 0 ? "text-loss" : ""}`}>{signed(tally.profit, 2)} units</span><span className="block text-xs text-muted">{tally.won}-{tally.lost}{tally.push ? `-${tally.push}` : ""}</span></span>
            </li>
          ))}
        </ol>
      ) : <p className="card p-5 text-center text-sm text-muted">No results {period === "all" ? "yet" : `in the last ${period === "week" ? 7 : 30} days`}. Locked picks count the morning after their game.</p>}
      {ranked.length && waiting.length ? <p className="mt-3 text-sm text-muted">No results {period === "all" ? "yet" : "in this period"}: {waiting.map((r) => (r.id === myId ? "you" : r.name)).join(", ")}.</p> : null}
      {myId ? null : <p className="mt-3 text-sm text-muted">Want to be on it? Start a proven record on your <Link href="/bets#proven" className="text-accent underline">Bets</Link> page.</p>}
    </Section>
  );
}
