"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useFollows } from "@/lib/bet-store";
import { splitByFollowed, teamKey } from "@/lib/follows";
import { pct } from "@/lib/format";
import { formatAmerican } from "@/lib/odds";
import type { PropRow } from "@/lib/prop-row";
import { TeamBadge } from "./team";
import { Empty, LeagueTag, Probability } from "./ui";

const PAGE = 24;

/** Prop cards; `searchable` adds the name search and stat filter. */
export function PropList({ rows, searchable = false }: { rows: PropRow[]; searchable?: boolean }) {
  const [query, setQuery] = useState("");
  const [stat, setStat] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const stats = [...new Set(rows.map((r) => r.stat))].sort();
  const q = query.trim().toLowerCase();
  const follows = useFollows();
  // Players on followed teams first; their team isn't always known, so then the matchup decides.
  const ordered = useMemo(() => splitByFollowed(rows, new Set(follows?.map(teamKey)), (r) => (r.team ? [r.team] : r.matchup.split(" @ ")).map((abbr) => ({ league: r.league, abbr }))).flat(), [rows, follows]);
  const matches = ordered.filter((r) => (!stat || r.stat === stat) && (!q || `${r.player} ${r.team} ${r.matchup}`.toLowerCase().includes(q)));

  return (
    <>
      {searchable ? (
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem]">
          <input type="search" aria-label="Search players or teams" placeholder="Search players or teams" className="field" value={query}
            onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
          <select aria-label="Filter by statistic" className="field" value={stat} onChange={(e) => { setStat(e.target.value); setLimit(PAGE); }}>
            <option value="">All statistics</option>
            {stats.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      ) : null}
      {matches.length ? (
        <div className="enter grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {matches.slice(0, limit).map((r) => (
            <Link key={r.id} href={`/props/${encodeURIComponent(r.id)}`} className="card card-link block p-4">
              <div className="flex items-center gap-3">
                {r.team ? <TeamBadge abbr={r.team} colors={r.colors} /> : null}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.player}</p>
                  <p className="mt-0.5 text-xs text-muted">{[r.position, r.team].filter(Boolean).join(", ")}{r.position || r.team ? " · " : ""}{r.matchup}</p>
                </div>
                <LeagueTag league={r.league} />
              </div>
              <p className="mt-3 flex items-baseline justify-between gap-3 text-sm"><span>{r.stat}</span> <strong className="text-2xl font-semibold tabular-nums">{r.line ?? "no line"}</strong></p>
              <dl className="mt-3 grid gap-1.5 border-t border-line pt-3 text-sm">
                {r.projection !== null ? <div className="flex justify-between gap-3"><dt className="text-muted">Projected average</dt><dd className="tabular-nums">{r.projection.toFixed(1)}</dd></div> : null}
                {r.modelOver ? <div className="flex justify-between gap-3"><dt className="text-muted">Model over (80% range)</dt><dd><Probability value={r.modelOver} /></dd></div> : null}
                {r.projection === null && r.best ? (["over", "under"] as const).map((side) => (
                  <div key={side} className="flex justify-between gap-3">
                    <dt className="text-muted">Best {side}</dt>
                    <dd className="text-right tabular-nums">{r.best![side].line} <strong>{formatAmerican(r.best![side].odds)}</strong> <span className="text-xs text-muted">{r.best![side].book}</span></dd>
                  </div>
                )) : null}
                <div className="flex justify-between gap-3"><dt className="text-muted">Market over</dt><dd className="tabular-nums">{r.marketOver !== null ? pct(r.marketOver) : "–"}</dd></div>
                {r.last10 ? <div className="flex justify-between gap-3"><dt className="text-muted">Over in last 10</dt><dd className="tabular-nums">{r.last10.overs} of {r.last10.decided}</dd></div> : null}
              </dl>
            </Link>
          ))}
        </div>
      ) : (
        <Empty title="No props match">Try a different name, statistic or league.</Empty>
      )}
      {matches.length > limit ? (
        <button type="button" className="btn mt-4 w-full" onClick={() => setLimit(limit + PAGE)}>Show more ({matches.length - limit} left)</button>
      ) : null}
    </>
  );
}
