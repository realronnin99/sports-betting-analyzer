import type { Metadata } from "next";
import { Suspense } from "react";
import { GameCard } from "@/components/game-card";
import { GameBrowser } from "@/components/game-browser";
import { teamRef } from "@/lib/follows";
import { Empty, LeagueTabs, Loading, PageHeader } from "@/components/ui";
import { addMoreBooks, listGamesOrNull } from "@/lib/data/request";
import { parseLeague } from "@/lib/leagues";

export const metadata: Metadata = { title: "Games" };

async function Games({ searchParams }: { searchParams: PageProps<"/games">["searchParams"] }) {
  const league = parseLeague((await searchParams).league);
  const listed = await listGamesOrNull(league);
  const games = listed && await addMoreBooks(listed);
  return (
    <>
      <LeagueTabs base="/games" current={league} />
      {!games ? <Empty title="Couldn't load these games">Try another league, or come back later. Your saved bets aren&apos;t affected.</Empty> : games.length ? (
        <GameBrowser now={new Date().getTime()} items={games.map((d) => ({ id: d.game.id, startsAt: d.game.startsAt, teams: [teamRef(d.game.away), teamRef(d.game.home)], names: `${d.game.away.name} ${d.game.home.name}`, card: <GameCard detail={d} /> }))} />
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
