import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BooksLink } from "@/components/book-picker";
import { GameBrowser } from "@/components/game-browser";
import { LocalTime } from "@/components/local-time";
import { ParlaySwitch } from "@/components/parlay-bar";
import { PriceAlertSwitch } from "@/components/price-alert";
import { PriceAge } from "@/components/price-age";
import { PricesDue } from "@/components/prices-due";
import { MovesNote } from "@/components/price-move";
import { OddsNote, OddsTable } from "@/components/odds-table";
import { LinkHint } from "@/components/link-hint";
import { TeamBadge } from "@/components/team";
import { Empty, LeagueTabs, LeagueTag, Loading, PageHeader } from "@/components/ui";
import { getProvider } from "@/lib/data";
import { canProve } from "@/lib/data/proven";
import { getMyBooks } from "@/lib/data/my-books";
import { getRequestProvider, listGamesOrNull } from "@/lib/data/request";
import { teamRef } from "@/lib/follows";
import { parseLeague } from "@/lib/leagues";
import { isFight, matchup, matchupName } from "@/lib/matchup";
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
  const mine = await getMyBooks();
  // Fights only have prices on who wins.
  const all = await listGamesOrNull(league);
  const games = market === "moneyline" ? all : all && all.filter((g) => !isFight(g.game));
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
      <div className="mb-3 flex flex-wrap gap-2"><BooksLink /><ParlaySwitch />{canProve() ? <PriceAlertSwitch /> : null}</div>
      {games?.some((g) => g.previous) ? <MovesNote /> : null}
      {!games ? <Empty title="Couldn't load these odds">Try another league, or come back later. Your saved bets aren&apos;t affected.</Empty> : games.length ? (
        <GameBrowser wide now={new Date().getTime()} items={games.map(({ game, odds, previous, pricesAt, pricesDue }) => ({
          id: game.id, startsAt: game.startsAt, teams: [teamRef(game.away), teamRef(game.home)], names: `${game.away.name} ${game.home.name}`, card: (
            <article className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-x-4 px-3 py-2">
                <h3 className="text-sm font-medium"><Link href={`/games/${game.id}`} className="flex min-h-14 items-center gap-2 hover:text-accent"><span className="flex shrink-0 gap-1"><TeamBadge abbr={game.away.abbr} colors={teamColors(game.away)} /><TeamBadge abbr={game.home.abbr} colors={teamColors(game.home)} /></span><span>{matchupName(game)}</span></Link></h3>
                <span className="flex items-center gap-2 text-xs text-muted"><LeagueTag league={game.league} /><LocalTime iso={game.startsAt} /></span>
              </div>
              {odds.length ? <PriceAge at={pricesAt} className="px-3 pb-2" /> : null}
              {!odds.length ? <p className="px-4 pb-5 text-sm text-muted"><PricesDue at={pricesDue} /></p> : <OddsTable quotes={gameMarket(odds, market)} before={gameMarket(previous ?? [], market)} market={market} betMarket={TITLES[market]} league={game.league} event={matchup(game)} startsAt={game.startsAt} isSimulated={provider.info.isSimulated} mine={mine}
                order={market === "total" ? "ab" : "ba"}
                sides={market === "total" ? { a: "Over", b: "Under" } : { a: game.home.abbr, b: game.away.abbr }}
                selection={(side, line) => market === "total" ? `${side === "a" ? "Over" : "Under"} ${line}` : `${side === "a" ? game.home.abbr : game.away.abbr}${line !== undefined ? ` ${formatLine(line)}` : ""}`} />}
            </article>
          ),
        }))} />
      ) : all?.length ? <Empty title="Fights don't have these">Pick Moneyline above to see who&apos;s favored to win.</Empty> : <Empty title="No odds available">Try another league.</Empty>}
      <OddsNote mine={mine} />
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
