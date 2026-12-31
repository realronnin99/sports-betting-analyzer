import Link from "next/link";
import { CheckLink } from "@/components/check-link";
import { FollowedGames } from "@/components/followed-games";
import type { Team } from "@/lib/types";
import { Suspense } from "react";
import { DashboardPerformance } from "@/components/dashboard-performance";
import { FriendsLink } from "@/components/friends-link";
import { InstallCard } from "@/components/install-card";
import { LocalTime } from "@/components/local-time";
import { NextGames } from "@/components/next-games";
import { HomeTop } from "@/components/home-top";
import { StartList } from "@/components/start-list";
import { TeamBadge } from "@/components/team";
import { ThemeButton } from "@/components/theme-button";
import { ValueList } from "@/components/value-list";
import { Welcome } from "@/components/welcome";
import { Empty, LeagueTag, Loading, PageHeader, Probability, Section } from "@/components/ui";
import { getProvider } from "@/lib/data";
import { canProve } from "@/lib/data/proven";
import { getMyBooks } from "@/lib/data/my-books";
import { addMoreBooks, getRequestProvider } from "@/lib/data/request";
import { pct, signed } from "@/lib/format";
import { compare, consensus, gameMarket } from "@/lib/market";
import { projectDetail } from "@/lib/model/game";
import { teamColors } from "@/lib/team-colors";
import { SAMPLE_HOURS_AHEAD, scanValue } from "@/lib/value";

async function Slate() {
  const provider = await getRequestProvider();
  const games = await provider.listGames();
  const { isSimulated } = provider.info;
  const mine = await getMyBooks();
  const scanFor = (books: string[]) => scanValue(games, new Date().getTime(), isSimulated ? SAMPLE_HOURS_AHEAD : undefined, books);
  const scan = scanFor(mine);
  const elsewhere = mine.length && !scan.picks.length ? scanFor([]).picks.length : 0;
  const nextChecks = await Promise.all(scan.waiting.map(async (league) => ({ league, at: await provider.nextPriceCheck?.(league) })));

  const gaps = games
    .flatMap((d) => {
      const projection = projectDetail(d);
      const market = consensus(gameMarket(d.odds, "moneyline"));
      return projection && market ? [{ game: d.game, gap: compare(projection.homeWin, market.a) }] : [];
    })
    .sort((x, y) => Math.abs(y.gap.diff) - Math.abs(x.gap.diff))
    .slice(0, 5);

  if (!games.length) return <div className="mt-8"><Empty title="No upcoming games">Check back later.</Empty></div>;

  // Best value stays with the main feed, whose prices were all checked at the same time.
  const everywhere = await addMoreBooks(games);
  const priced = everywhere.filter((g) => g.odds.length);
  // An empty list shouldn't be the first thing people see.
  const value = <ValueList scan={scan} nextChecks={nextChecks} isSimulated={isSimulated} mine={mine.length} elsewhere={elsewhere} />;
  return (
    <>
      {scan.picks.length ? value : null}
      <FollowedGames games={everywhere.map(({ game, odds }) => {
        const side = (t: Team) => ({ league: t.league, abbr: t.abbr, name: t.name, colors: teamColors(t) });
        return { id: game.id, league: game.league, startsAt: game.startsAt, away: side(game.away), home: side(game.home), homeChance: consensus(gameMarket(odds, "moneyline"))?.a ?? null };
      })} />
      {priced.length ? <NextGames games={priced.slice(0, 6)} mine={mine} /> : null}
      {scan.picks.length ? null : value}
      {gaps.length ? <Section title="Where the model disagrees" note="Usually the simple model is missing something, so treat these as questions, not picks.">
        <ul className="card overflow-hidden divide-y divide-line">
          {gaps.map(({ game, gap }) => (
            <li key={game.id}>
              <Link href={`/games/${game.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-raised">
                <TeamBadge abbr={game.home.abbr} colors={teamColors(game.home)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium break-words">{game.home.name} to win</span>
                  <span className="mt-1 block text-xs text-muted"><LeagueTag league={game.league} /> <LocalTime iso={game.startsAt} /></span>
                </span>
                <span className="shrink-0 text-right text-sm">
                  <Probability value={gap.model} />
                  <span className="block text-xs text-muted">market {pct(gap.market)}, {signed(gap.diff * 100, 0)} pts</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section> : null}
    </>
  );
}

export default function DashboardPage() {
  const { results, pregamePrices, info } = getProvider();
  return (
    <>
      <Suspense fallback={null}><Welcome /></Suspense>
      <PageHeader title="Dashboard" action={<ThemeButton />} />
      <HomeTop>
        <StartList />
        <CheckLink />
        <DashboardPerformance settle={Boolean(results) && info.hasProps} prices={Boolean(pregamePrices)} />
        {canProve() ? <FriendsLink /> : null}
        <InstallCard />
      </HomeTop>
      <Suspense fallback={<div className="mt-8"><Loading /></div>}>
        <Slate />
      </Suspense>
    </>
  );
}
