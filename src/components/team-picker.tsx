"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { toggleFollow, useFollows } from "@/lib/bet-store";
import type { TeamColors } from "@/lib/color";
import { MAX_FOLLOWS, teamKey, type TeamRef } from "@/lib/follows";
import { TeamBadge } from "./team";
import { Empty, Loading } from "./ui";

export interface PickerTeam extends TeamRef {
  name: string;
  colors: TeamColors | null;
  /** Left out until someone searches or asks for the full list. */
  isExtra?: boolean;
}

export function TeamPicker({ groups }: { groups: { label: string; note?: string; teams: PickerTeam[] }[] }) {
  const follows = useFollows();
  const [query, setQuery] = useState("");
  const [isFull, setFull] = useState(false);
  const [error, setError] = useState("");
  if (!follows) return <Loading />;
  const followed = new Set(follows.map(teamKey));
  const q = query.trim().toLowerCase();
  // Anything followed that isn't in the lists, so it can still be turned off.
  const listed = new Set(groups.flatMap((g) => g.teams.map(teamKey)));
  const away = follows.filter((t) => !listed.has(teamKey(t))).map((t): PickerTeam => ({ ...t, name: t.abbr, colors: null }));
  const shown = [...(away.length ? [{ label: "Also following", note: undefined, teams: away }] : []), ...groups]
    .map((g) => {
      const teams = g.teams.filter((t) => (q ? `${g.label} ${t.abbr} ${t.name}`.toLowerCase().includes(q) : isFull || !t.isExtra || followed.has(teamKey(t))));
      return { ...g, teams, hidden: q ? 0 : g.teams.length - teams.length, total: g.teams.length };
    })
    .filter((g) => g.teams.length);
  const toggle = (team: PickerTeam) => {
    const isOn = followed.has(teamKey(team));
    setError(toggleFollow(team) ? "" : !isOn && follows.length >= MAX_FOLLOWS ? `You can follow up to ${MAX_FOLLOWS} teams.` : "This browser refused to save the change.");
  };
  return (
    <>
      <input type="search" aria-label="Search teams" placeholder="Search teams, like Penn State" className="field" value={query} onChange={(e) => setQuery(e.target.value)} />
      <p role="status" className="mt-3 text-sm text-muted">{follows.length ? `Following ${follows.length} ${follows.length === 1 ? "team" : "teams"}` : "Not following any teams yet"}</p>
      {error ? <p role="alert" className="mt-2 text-sm text-loss">{error}</p> : null}
      {shown.length ? shown.map((g) => (
        <section key={g.label} className="mt-6">
          <h2 className="text-lg font-semibold">{g.label}</h2>
          {g.note ? <p className="mt-0.5 text-sm text-muted">{g.note}</p> : null}
          <ul className="mt-3 grid gap-2 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
            {g.teams.map((t) => {
              const isOn = followed.has(teamKey(t));
              return (
                <li key={teamKey(t)} className="grid">
                  <button type="button" aria-pressed={isOn} onClick={() => toggle(t)}
                    className={`flex min-h-14 min-w-0 cursor-pointer items-center gap-2 rounded-xl border px-2 py-2 text-left text-sm font-medium ${isOn ? "border-accent bg-accent-soft" : "border-line bg-card hover:border-muted"}`}>
                    <TeamBadge abbr={t.abbr} colors={t.colors} />
                    <span className="min-w-0 flex-1 leading-tight tracking-tight break-words">{t.name}</span>
                    <Star className={`size-4 shrink-0 ${isOn ? "fill-current text-accent" : "text-muted"}`} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          {g.hidden ? <button type="button" className="btn mt-3 w-full" onClick={() => setFull(true)}>Show all {g.total} schools</button> : null}
        </section>
      )) : <div className="mt-6"><Empty title="No teams match">Try a team name or abbreviation.</Empty></div>}
    </>
  );
}
