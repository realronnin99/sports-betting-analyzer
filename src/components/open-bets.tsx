"use client";

import { useState } from "react";
import { money } from "@/lib/format";
import { formatAmerican } from "@/lib/odds";
import type { Bet } from "@/lib/types";
import { LocalTime } from "./local-time";
import { LeagueTag, MoreLink } from "./ui";

const SHOWN = 4;
const TWO_DAYS = 2 * 86_400_000;

function Status({ bet, now }: { bet: Bet; now: number }) {
  if (bet.startsAt && Date.parse(bet.startsAt) > now) return <>Starts <LocalTime iso={bet.startsAt} /></>;
  if (Date.parse(bet.startsAt ?? bet.placedAt) < now - TWO_DAYS) return <span className="text-warn">Needs its result</span>;
  return <>{bet.startsAt ? "Waiting for the result" : "Open"}</>;
}

/** Bets that haven't settled, next to start first. */
export function OpenBets({ bets, stake }: { bets: Bet[]; stake: number }) {
  const [now] = useState(() => Date.now());
  const order = (b: Bet) => (b.startsAt ? Date.parse(b.startsAt) : Infinity);
  const open = bets.filter((b) => b.result === "pending").sort((x, y) => (order(x) === order(y) ? 0 : order(x) - order(y)));
  if (!open.length) return null;
  return (
    <div className="card overflow-hidden">
      <div className="flex min-h-[3.25rem] items-center justify-between gap-4 px-4 py-1">
        <h2 className="font-semibold">{open.length} open {open.length === 1 ? "bet" : "bets"}, {money(stake)} at stake</h2>
        <MoreLink href="/bets">All bets</MoreLink>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {open.slice(0, SHOWN).map((b) => (
          <li key={b.id} className="flex items-start justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium break-words">{b.selection} <span className="tabular-nums">{formatAmerican(b.odds)}</span></p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{b.legs ? null : <><LeagueTag league={b.league} /> </>}{b.event}<br /><Status bet={b} now={now} /></p>
            </div>
            <p className="shrink-0 text-sm text-muted tabular-nums">{money(b.stake)}{b.isBonus ? " bonus" : ""}</p>
          </li>
        ))}
      </ul>
      {open.length > SHOWN ? <p className="border-t border-line px-4 py-2.5 text-xs text-muted">And {open.length - SHOWN} more</p> : null}
    </div>
  );
}
