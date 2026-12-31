"use client";

import { Star } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useBets, useFollows } from "@/lib/bet-store";
import type { TeamColors } from "@/lib/color";
import { splitByFollowed, teamKey, type TeamRef } from "@/lib/follows";
import { pct } from "@/lib/format";
import type { LeagueId } from "@/lib/types";
import { LocalTime } from "./local-time";
import { TeamBadge } from "./team";
import { LeagueTag, MoreLink, Section } from "./ui";

export const useFollowedKeys = () => {
  const follows = useFollows();
  return useMemo(() => new Set(follows?.map(teamKey)), [follows]);
};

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
  const bets = useBets();
  if (!follows || !bets) return null;
  if (!follows.length) {
    // Until the first bet, the Get started card asks this.
    if (!bets.length) return null;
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
                      <span className="sr-only">Chance to win the game: </span>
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
