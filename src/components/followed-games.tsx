"use client";

import { Star } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useFollows } from "@/lib/bet-store";
import type { TeamColors } from "@/lib/color";
import { splitByFollowed, teamKey, type TeamRef } from "@/lib/follows";
import { pct } from "@/lib/format";
import type { LeagueId } from "@/lib/types";
import { LocalTime } from "./local-time";
import { TeamBadge } from "./team";
import { LeagueTag, MoreLink, Section } from "./ui";

const useFollowedKeys = () => {
  const follows = useFollows();
  return useMemo(() => new Set(follows?.map(teamKey)), [follows]);
};

/** Game cards with followed teams' games on top. */
export function GamesByTeam({ items }: { items: { id: string; teams: TeamRef[]; card: React.ReactNode }[] }) {
  const [mine, rest] = splitByFollowed(items, useFollowedKeys(), (i) => i.teams);
  const grid = (list: typeof items) => <div className="enter grid gap-4 md:grid-cols-2">{list.map((i) => <div key={i.id} className="grid">{i.card}</div>)}</div>;
  if (!mine.length) return grid(rest);
  return (
    <>
      <h2 className="mb-3 text-lg font-semibold">Your teams</h2>
      {grid(mine)}
      {rest.length ? <><h2 className="mt-8 mb-3 text-lg font-semibold">Other games</h2>{grid(rest)}</> : null}
    </>
  );
}

type Side = TeamRef & { name: string; colors: TeamColors | null };
export interface SlimGame {
  id: string;
  league: LeagueId;
  startsAt: string;
  away: Side;
  home: Side;
  homeChance: number | null;
}

const SHOWN = 5;

/** The dashboard's list of games for followed teams, or a one-line invitation to follow some. */
export function FollowedGames({ games }: { games: SlimGame[] }) {
  const follows = useFollows();
  const keys = useFollowedKeys();
  if (!follows) return null;
  if (!follows.length) {
    return (
      <div className="card mt-8 flex min-h-[4.5rem] items-center gap-3 px-4 py-3">
        <Star className="size-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1"><h2 className="font-semibold">Follow your teams</h2><p className="mt-0.5 text-sm text-muted">Their games and players show first.</p></div>
        <MoreLink href="/teams">Pick teams</MoreLink>
      </div>
    );
  }
  const [mine] = splitByFollowed(games, keys, (g) => [g.away, g.home]);
  return (
    <Section title="Your teams" action={<MoreLink href="/teams">Edit teams</MoreLink>}>
      <div className="card overflow-hidden">
        {mine.length ? (
          <ul className="divide-y divide-line">
            {mine.slice(0, SHOWN).map((g) => (
              <li key={g.id}>
                <Link href={`/games/${g.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-raised">
                  <span className="flex shrink-0 gap-1"><TeamBadge abbr={g.away.abbr} colors={g.away.colors} /><TeamBadge abbr={g.home.abbr} colors={g.home.colors} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium break-words">{g.away.name} at {g.home.name}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted"><LeagueTag league={g.league} /> <LocalTime iso={g.startsAt} /></span>
                  </span>
                  {g.homeChance !== null ? (
                    <span className="shrink-0 text-right text-xs text-muted tabular-nums">
                      <span className="sr-only">Market win chance: </span>
                      <span className="block">{g.away.abbr} <strong className="text-sm text-ink">{pct(1 - g.homeChance)}</strong></span>
                      <span className="block">{g.home.abbr} <strong className="text-sm text-ink">{pct(g.homeChance)}</strong></span>
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-5 text-center text-sm text-muted">No upcoming games for your teams right now.</p>}
        {mine.length > SHOWN ? <p className="border-t border-line px-4 py-2.5 text-xs text-muted">And {mine.length - SHOWN} more on the Games page</p> : null}
      </div>
    </Section>
  );
}
