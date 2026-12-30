import type { Metadata } from "next";
import { Suspense } from "react";
import { GameCard } from "@/components/game-card";
import { Empty, LeagueTabs, Loading, PageHeader } from "@/components/ui";
import { getRequestProvider } from "@/lib/data/request";
import { parseLeague } from "@/lib/leagues";

export const metadata: Metadata = { title: "Games" };

async function Games({ searchParams }: { searchParams: PageProps<"/games">["searchParams"] }) {
  const league = parseLeague((await searchParams).league);
  const games = await (await getRequestProvider()).listGames(league);
  return (
    <>
      <LeagueTabs base="/games" current={league} />
      {games.length ? (
        <div className="enter grid gap-4 md:grid-cols-2">{games.map((d) => <GameCard key={d.game.id} detail={d} />)}</div>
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
