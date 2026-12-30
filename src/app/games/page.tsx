import type { Metadata } from "next";
import { Suspense } from "react";
import { GameCard } from "@/components/game-card";
import { GamesByTeam } from "@/components/followed-games";
import { teamRef } from "@/lib/follows";
import { Empty, LeagueTabs, Loading, PageHeader } from "@/components/ui";
import { listGamesOrNull } from "@/lib/data/request";
import { parseLeague } from "@/lib/leagues";

export const metadata: Metadata = { title: "Games" };

async function Games({ searchParams }: { searchParams: PageProps<"/games">["searchParams"] }) {
  const league = parseLeague((await searchParams).league);
  const games = await listGamesOrNull(league);
  return (
    <>
      <LeagueTabs base="/games" current={league} />
      {!games ? <Empty title="Couldn't load these games">Try another league, or come back later. Your saved bets aren&apos;t affected.</Empty> : games.length ? (
        <GamesByTeam items={games.map((d) => ({ id: d.game.id, teams: [teamRef(d.game.away), teamRef(d.game.home)], card: <GameCard detail={d} /> }))} />
      ) : (
        <Empty title="No upcoming games">Try another league.</Empty>
      )}
    </>
  );
}

export default function GamesPage({ searchParams }: PageProps<"/games">) {
  return (
    <>
      <PageHeader title="Upcoming games">Open a game for matchup trends, projections and every book&apos;s prices.</PageHeader>
      <Suspense fallback={<Loading />}><Games searchParams={searchParams} /></Suspense>
    </>
  );
}
