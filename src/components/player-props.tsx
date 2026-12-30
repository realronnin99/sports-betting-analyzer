"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { trackHref } from "@/lib/bet-link";
import { formatAmerican } from "@/lib/odds";
import { groupByPlayer, propSelection } from "@/lib/player-props";
import type { PropRow } from "@/lib/prop-row";
import { normalize } from "@/lib/team-names";
import { LinkHint } from "./link-hint";
import { TeamBadge } from "./team";
import { Empty } from "./ui";

const PAGE = 15;

/** Every player with a prop in one game, with the best over and under price for each statistic. */
export function PlayerPropList({ rows, startsAt, isSimulated }: { rows: PropRow[]; startsAt: string; isSimulated: boolean }) {
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState("");
  const [stat, setStat] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const stats = useMemo(() => [...new Set(rows.map((r) => r.stat))], [rows]);
  const teams = useMemo(() => [...new Set(rows.map((r) => r.team).filter(Boolean))].sort(), [rows]);
  const q = normalize(query);
  const players = useMemo(() => groupByPlayer(rows.filter((r) => (!team || r.team === team) && (!stat || r.stat === stat) && (!q || normalize(r.player).includes(q)))), [rows, team, stat, q]);
  const pick = (set: (v: string) => void) => (v: string) => { set(v); setLimit(PAGE); };
  const toggle = (key: string) => { const next = new Set(open); if (!next.delete(key)) next.add(key); setOpen(next); };

  return (
    <div className="mt-5">
      <input type="search" aria-label="Search players" placeholder="Search players" className="field" value={query} autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => pick(setQuery)(e.target.value)} />
      {teams.length > 1 ? <Chips label="Team" all="Both teams" options={teams} value={team} onPick={pick(setTeam)} /> : null}
      <Chips label="Statistic" all="All props" options={stats} value={stat} onPick={pick(setStat)} />
      <p className="mt-3 mb-3 text-sm text-muted">Best price on each side. Tap one to add it to your bets, or tap the prop&apos;s name to compare every sportsbook.</p>
      <p role="status" className="sr-only">{q || team || stat ? `${players.length} ${players.length === 1 ? "player" : "players"} found` : ""}</p>
      <ul className="grid gap-3 lg:grid-cols-2 lg:items-start">
        {players.slice(0, limit).map((p) => {
          // Choosing one statistic already narrows it down, so nothing needs opening.
          const isOpen = Boolean(stat) || players.length === 1 || open.has(p.key);
          const first = p.props[0];
          const name = (
            <>
              {p.team ? <TeamBadge abbr={p.team} colors={first.colors} /> : null}
              <span className="min-w-0 flex-1 text-left"><span className="block font-medium break-words">{p.player}</span>
                {isOpen ? null : <span className="mt-0.5 block truncate text-xs text-muted">{p.props.length} {p.props.length === 1 ? "prop" : "props"}: {p.props.map((r) => r.stat).join(", ")}</span>}
              </span>
            </>
          );
          return (
            <li key={p.key} className="card overflow-hidden">
              <h2>{stat || players.length === 1 ? <span className="flex items-center gap-3 px-4 pt-3">{name}</span> : (
                <button type="button" aria-expanded={isOpen} onClick={() => toggle(p.key)} className="flex min-h-16 w-full cursor-pointer items-center gap-3 px-4 py-2 hover:bg-raised">
                  {name}<ChevronDown className={`size-5 shrink-0 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
              )}</h2>
              {isOpen ? <ul className="divide-y divide-line px-4 pb-2">{p.props.map((r) => <Row key={r.id} row={r} startsAt={startsAt} isSimulated={isSimulated} />)}</ul> : null}
            </li>
          );
        })}
      </ul>
      {players.length ? null : <Empty title="No players match">Try another name, team or prop.</Empty>}
      {players.length > limit ? <button type="button" className="btn mt-4 w-full" onClick={() => setLimit(limit + PAGE)}>Show more ({players.length - limit} left)</button> : null}
    </div>
  );
}

function Row({ row, startsAt, isSimulated }: { row: PropRow; startsAt: string; isSimulated: boolean }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_5.25rem_5.25rem] items-center gap-2 py-2.5">
      <Link href={`/props/${encodeURIComponent(row.id)}`} className="relative flex min-h-11 items-center text-sm leading-snug hover:text-accent"><span className="min-w-0 break-words underline decoration-line underline-offset-4">{row.stat}</span><LinkHint /></Link>
      {(["over", "under"] as const).map((side) => {
        const best = row.best?.[side];
        return best ? (
          <Link key={side} href={trackHref({ league: row.league, event: row.matchup, market: "Player prop", selection: propSelection(row.player, side, best.line, row.stat), book: best.book, odds: best.odds, startsAt, fromSampleData: isSimulated })}
            className="relative flex min-h-14 flex-col items-center justify-center rounded-lg border border-line px-1 py-1 text-center text-sm tabular-nums hover:border-muted">
            <span className="text-xs text-muted"><span className="capitalize">{side}</span> <span className="text-ink">{best.line}</span></span>
            <span className="font-semibold text-accent">{formatAmerican(best.odds)}</span>
            <span className="max-w-full truncate text-[11px] text-muted">{best.book}</span>
            <span className="sr-only">. Add to tracker</span><LinkHint />
          </Link>
        ) : <span key={side} className="text-center text-sm text-muted">–</span>;
      })}
    </li>
  );
}

function Chips({ label, all, options, value, onPick }: { label: string; all: string; options: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
      {["", ...options].map((o) => (
        <button key={o} type="button" aria-pressed={value === o} onClick={() => onPick(o)}
          className={`min-h-11 shrink-0 cursor-pointer rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition active:scale-95 ${value === o ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-muted hover:text-ink"}`}>{o || all}</button>
      ))}
    </div>
  );
}
