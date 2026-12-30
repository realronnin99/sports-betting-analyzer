import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LocalTime } from "@/components/local-time";
import { OddsNote, OddsTable } from "@/components/odds-table";
import { LinkHint } from "@/components/link-hint";
import { TeamBadge } from "@/components/team";
import { Empty, LeagueTabs, LeagueTag, Loading, PageHeader } from "@/components/ui";
import { getProvider } from "@/lib/data";
import { getRequestProvider, listGamesOrNull } from "@/lib/data/request";
import { parseLeague } from "@/lib/leagues";
import { gameMarket, MARKET_KEYS } from "@/lib/market";
import { formatLine } from "@/lib/odds";
import { teamColors } from "@/lib/team-colors";
import type { BetMarket } from "@/lib/types";

export const metadata: Metadata = { title: "Odds comparison" };

const TITLES: Record<string, BetMarket> = { moneyline: "Moneyline", spread: "Spread", total: "Total" };

async function Odds({ searchParams }: { searchParams: PageProps<"/odds">["searchParams"] }) {
  const query = await searchParams;
  const league = parseLeague(query.league);
  const market = MARKET_KEYS.find((k) => k === query.market) ?? "moneyline";
  const provider = await getRequestProvider();
  const games = await listGamesOrNull(league);
  return (
    <>
      <nav aria-label="Market" className="mb-3 grid grid-cols-3 rounded-xl border border-line bg-card p-1 sm:max-w-sm">
        {MARKET_KEYS.map((k) => (
          <Link key={k} href={`/odds?${new URLSearchParams({ market: k, ...(league ? { league } : {}) })}`} aria-current={k === market ? "true" : undefined}
            className={`relative flex min-h-11 items-center justify-center rounded-lg text-sm font-medium ${k === market ? "bg-accent-soft text-accent" : "text-muted hover:text-ink"}`}>
            {TITLES[k]}<LinkHint />
          </Link>
        ))}
      </nav>
      <LeagueTabs base="/odds" current={league} extra={`market=${market}`} />
      {!games ? <Empty title="Couldn't load these odds">Try another league, or come back later. Your saved bets aren&apos;t affected.</Empty> : games.length ? (
        <div className="enter grid gap-4">
          {games.map(({ game, odds }) => (
            <article key={game.id} className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-x-4 px-3 py-2">
                <h2 className="text-sm font-medium"><Link href={`/games/${game.id}`} className="flex min-h-14 items-center gap-2 hover:text-accent"><span className="flex shrink-0 gap-1"><TeamBadge abbr={game.away.abbr} colors={teamColors(game.away)} /><TeamBadge abbr={game.home.abbr} colors={teamColors(game.home)} /></span><span>{game.away.name} at {game.home.name}</span></Link></h2>
                <span className="flex items-center gap-2 text-xs text-muted"><LeagueTag league={game.league} /><LocalTime iso={game.startsAt} /></span>
              </div>
              <OddsTable quotes={gameMarket(odds, market)} market={market} betMarket={TITLES[market]} league={game.league} event={`${game.away.abbr} @ ${game.home.abbr}`} startsAt={game.startsAt} isSimulated={provider.info.isSimulated}
                order={market === "total" ? "ab" : "ba"}
                sides={market === "total" ? { a: "Over", b: "Under" } : { a: game.home.abbr, b: game.away.abbr }}
                selection={(side, line) => market === "total" ? `${side === "a" ? "Over" : "Under"} ${line}` : `${side === "a" ? game.home.abbr : game.away.abbr}${line !== undefined ? ` ${formatLine(line)}` : ""}`} />
            </article>
          ))}
        </div>
      ) : <Empty title="No odds available">Try another league.</Empty>}
      <OddsNote />
    </>
  );
}

export default function OddsPage({ searchParams }: PageProps<"/odds">) {
  const { isSimulated } = getProvider().info;
  return (
    <>
      <PageHeader title="Odds comparison">
        See which book has the best number for each side.{isSimulated ? " Books A to D are fictional." : ""}
      </PageHeader>
      <Suspense fallback={<Loading />}><Odds searchParams={searchParams} /></Suspense>
    </>
  );
}
