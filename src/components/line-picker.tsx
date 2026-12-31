"use client";

import { Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { trackHref } from "@/lib/bet-link";
import { atMine, isMine, mineFirst } from "@/lib/books";
import { pct } from "@/lib/format";
import { fairOver, type LineOption } from "@/lib/lines";
import { americanToDecimal, formatAmerican, formatLine } from "@/lib/odds";
import { propSelection } from "@/lib/player-props";
import type { LeagueId } from "@/lib/types";
import { LinkHint } from "./link-hint";

export type LineSubject = { kind: "prop"; player: string; stat: string } | { kind: "total" } | { kind: "spread"; home: string; away: string };

/** Moves a line up and down through the ones books really offer. */
export function LinePicker({ options, usual, subject, recent = [], isBare = false, mine = [], league, event, startsAt, isSimulated }: {
  options: LineOption[];
  /** The line most books use. */
  usual: number;
  subject: LineSubject;
  /** Results of the last few games, when they've been loaded. */
  recent?: number[];
  /** Already inside a card. */
  isBare?: boolean;
  /** The visitor's sportsbooks, which come first and are the only ones that can be best. */
  mine?: readonly string[];
  league: LeagueId;
  event: string;
  startsAt: string;
  isSimulated: boolean;
}) {
  const start = Math.max(0, options.findIndex((o) => o.line === usual));
  const [at, setAt] = useState(start);
  const { line } = options[at];
  const prices = mineFirst(options[at].prices, mine, (p) => p.book);
  const fair = fairOver(prices);
  const best = (side: "over" | "under") => {
    const own = atMine(prices.filter((p) => p[side] !== null), mine, (p) => p.book);
    const top = Math.max(...own.map((p) => americanToDecimal(p[side]!)));
    return new Set(prices.length > 1 ? own.filter((p) => americanToDecimal(p[side]!) === top) : []);
  };
  const top = { over: best("over"), under: best("under") };
  const isSpread = subject.kind === "spread";
  const label = (side: "over" | "under") => (isSpread ? (side === "over" ? `${subject.home} ${formatLine(line)}` : `${subject.away} ${formatLine(0 - line)}`) : `${side === "over" ? "Over" : "Under"} ${line}`);
  const about = isSpread ? `${subject.home} spread` : subject.kind === "total" ? "total" : subject.stat.toLowerCase();
  const step = (by: 1 | -1, name: string, Icon: typeof Plus) => (
    <button type="button" aria-label={name} disabled={!options[at + by]} onClick={() => setAt(at + by)}
      className="flex size-14 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-raised transition hover:border-muted active:scale-95 disabled:cursor-default disabled:opacity-40"><Icon className="size-6" aria-hidden="true" /></button>
  );
  return (
    <div className={isBare ? "px-4 pb-4 sm:px-5" : "card p-4 sm:p-5"}>
      <div className="mx-auto flex max-w-sm items-center justify-between gap-3">
        {step(-1, isSpread ? `Lower ${about}` : `Lower ${subject.kind === "total" ? "total" : "line"}`, Minus)}
        <p role="status" className="min-w-0 text-center">
          <span className="block text-sm text-muted">{isSpread ? subject.home : "Over / under"}</span>
          <strong className="block text-4xl font-semibold tabular-nums">{isSpread ? formatLine(line) : line}</strong>
          {isSpread ? <span className="block text-sm text-muted">{label("under")}</span> : null}
          <span className="sr-only"> {about}</span>
        </p>
        {step(1, isSpread ? `Raise ${about}` : `Higher ${subject.kind === "total" ? "total" : "line"}`, Plus)}
      </div>
      <div className="mt-1 flex min-h-11 items-center justify-center text-sm text-muted">
        {at === start ? "The line most books use" : <button type="button" className="min-h-11 cursor-pointer px-3 text-accent hover:underline" onClick={() => setAt(start)}>Back to {isSpread ? formatLine(usual) : usual}</button>}
      </div>
      <dl className="mt-1 grid gap-1.5 border-t border-line pt-3 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-muted">Fair chance of {isSpread ? label("over") : "over"}</dt><dd className="tabular-nums">{fair ? pct(fair.over) : "Unknown"}</dd></div>
        {recent.length ? <div className="flex justify-between gap-3"><dt className="text-muted">Over in last {recent.length}</dt><dd className="tabular-nums">{recent.filter((v) => v > line).length} of {recent.length}</dd></div> : null}
      </dl>
      <ul className="mt-3 divide-y divide-line border-t border-line">
        {prices.map((p) => (
          <li key={p.book} className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-2 py-2.5 text-sm">
            <span className={`break-words ${mine.length && isMine(p.book, mine) ? "font-medium text-accent" : ""}`}>{p.book}</span>
            {(["over", "under"] as const).map((side) => {
              const odds = p[side];
              if (odds === null) return <span key={side} className="text-center text-muted"><span aria-hidden="true">–</span><span className="sr-only">No price for {label(side)}</span></span>;
              const isBest = top[side].has(p);
              return (
                <Link key={side} href={trackHref({ league, event, market: subject.kind === "prop" ? "Player prop" : isSpread ? "Spread" : "Total", selection: subject.kind === "prop" ? propSelection(subject.player, side, line, subject.stat) : label(side), book: p.book, odds, startsAt, fromSampleData: isSimulated })}
                  className={`relative flex min-h-12 flex-col items-center justify-center rounded-lg border tabular-nums ${isBest ? "border-accent bg-accent-soft" : "border-line hover:border-muted"}`}>
                  <span className="text-xs text-muted">{label(side)}</span>
                  <span className={isBest ? "font-semibold text-accent" : ""}>{formatAmerican(odds)}</span>
                  <span className="sr-only">{isBest ? ". Best price" : ""}. Add to tracker</span><LinkHint />
                </Link>
              );
            })}
          </li>
        ))}
      </ul>
      {fair ? null : <p className="mt-3 text-xs text-muted">Books only price one side of this line, so its fair chance can&apos;t be worked out.</p>}
    </div>
  );
}
