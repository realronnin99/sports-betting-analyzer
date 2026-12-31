"use client";

import { ChevronDown, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { trackHref } from "@/lib/bet-link";
import { bookLabel } from "@/lib/books";
import { injuryLabel } from "@/lib/injuries";
import { formatAmerican } from "@/lib/odds";
import { groupByPlayer, propSelection } from "@/lib/player-props";
import type { PropRow } from "@/lib/prop-row";
import { normalize } from "@/lib/team-names";
import { LinkHint } from "./link-hint";
import { TeamBadge } from "./team";
import { Empty } from "./ui";

const PAGE = 15;

/** Every player with a prop in one game, with the best over and under price for each statistic. */
export function PlayerPropList({ rows, startsAt, isSimulated, mine }: { rows: PropRow[]; startsAt: string; isSimulated: boolean; mine: readonly string[] }) {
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
      <p className="mt-3 mb-3 text-sm text-muted">Tap plus or minus to move a line. Tap a price to add it to your bets, or the prop&apos;s name to compare every sportsbook.</p>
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
                {first.injury ? <span className={`mt-0.5 block text-xs font-medium ${first.injury.status === "Out" ? "text-loss" : first.injury.status ? "text-warn" : "text-muted"}`}>{injuryLabel(first.injury)}{first.injury.reason ? ` (${first.injury.reason.toLowerCase()})` : ""}</span> : null}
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
              {isOpen ? <ul className="divide-y divide-line px-4 pb-2">{p.props.map((r) => <Row key={r.id} row={r} startsAt={startsAt} isSimulated={isSimulated} mine={mine} />)}</ul> : null}
            </li>
          );
        })}
      </ul>
      {players.length ? null : <Empty title="No players match">Try another name, team or prop.</Empty>}
      {players.length > limit ? <button type="button" className="btn mt-4 w-full" onClick={() => setLimit(limit + PAGE)}>Show more ({players.length - limit} left)</button> : null}
    </div>
  );
}

function Row({ row, startsAt, isSimulated, mine }: { row: PropRow; startsAt: string; isSimulated: boolean; mine: readonly string[] }) {
  const lines = row.lines ?? [];
  const [at, setAt] = useState(() => Math.max(0, lines.findIndex(([line]) => line === row.line)));
  const chosen = lines[at];
  const step = (by: 1 | -1, name: string, Icon: typeof Plus) => (
    <button type="button" aria-label={`${name} ${row.player} ${row.stat.toLowerCase()} line`} disabled={!lines[at + by]} onClick={() => setAt(at + by)}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-raised transition hover:border-muted active:scale-95 disabled:cursor-default disabled:opacity-40"><Icon className="size-4" aria-hidden="true" /></button>
  );
  return (
    <li className="py-2.5">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/props/${encodeURIComponent(row.id)}`} className="relative flex min-h-11 min-w-0 items-center text-sm leading-snug hover:text-accent"><span className="min-w-0 break-words underline decoration-line underline-offset-4">{row.stat}</span><LinkHint /></Link>
        {chosen ? <div className="flex shrink-0 items-center">{step(-1, "Lower", Minus)}<strong role="status" className="w-14 text-center text-lg font-semibold tabular-nums">{chosen[0]}</strong>{step(1, "Raise", Plus)}</div> : null}
      </div>
      {chosen ? (
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {(["over", "under"] as const).map((side) => {
            const [odds, book] = side === "over" ? [chosen[1], chosen[2]] : [chosen[3], chosen[4]];
            return odds === null ? <span key={side} className="flex min-h-14 items-center justify-center rounded-lg border border-dashed border-line text-xs text-muted">No {side} at {chosen[0]}</span> : (
              <Link key={side} href={trackHref({ league: row.league, event: row.matchup, market: "Player prop", selection: propSelection(row.player, side, chosen[0], row.stat), book, odds, startsAt, fromSampleData: isSimulated })}
                className="relative flex min-h-14 flex-col items-center justify-center rounded-lg border border-line px-1 py-1 text-center text-sm tabular-nums hover:border-muted">
                <span className="text-xs text-muted"><span className="capitalize">{side}</span> <span className="text-ink">{chosen[0]}</span></span>
                <span className="font-semibold text-accent">{formatAmerican(odds)}</span>
                <span className="max-w-full text-[11px] leading-tight break-words text-muted">{bookLabel(book, mine)}</span>
                <span className="sr-only">. Add to tracker</span><LinkHint />
              </Link>
            );
          })}
        </div>
      ) : <p className="text-sm text-muted">No prices right now.</p>}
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
