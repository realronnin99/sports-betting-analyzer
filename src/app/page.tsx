import Link from "next/link";
import { Suspense } from "react";
import { DashboardPerformance } from "@/components/dashboard-performance";
import { GameCard } from "@/components/game-card";
import { LocalTime } from "@/components/local-time";
import { Logo } from "@/components/logo";
import { TeamBadge } from "@/components/team";
import { ThemeButton } from "@/components/theme-button";
import { Empty, LeagueTag, Loading, MoreLink, PageHeader, Probability, Section } from "@/components/ui";
import { getRequestProvider } from "@/lib/data/request";
import { pct, signed } from "@/lib/format";
import { compare, consensus, gameMarket } from "@/lib/market";
import { projectDetail } from "@/lib/model/game";
import { americanToDecimal, formatAmerican } from "@/lib/odds";
import { teamColors } from "@/lib/team-colors";

async function Slate() {
  const games = await (await getRequestProvider()).listGames();

  // How much the payout differs between the best and worst moneyline price.
  const shopping = games
    .flatMap((d) =>
      (["a", "b"] as const).map((side) => {
        const quotes = gameMarket(d.odds, "moneyline").sort((x, y) => americanToDecimal(y[side]) - americanToDecimal(x[side]));
        if (quotes.length < 2) return null;
        const [best, worst] = [quotes[0], quotes[quotes.length - 1]];
        return { game: d.game, team: side === "a" ? d.game.home : d.game.away, best, worst, side, gain: americanToDecimal(best[side]) / americanToDecimal(worst[side]) - 1 };
      }),
    )
    .filter((x) => x !== null)
    .sort((x, y) => y.gain - x.gain)
    .slice(0, 5);

  const gaps = games
    .flatMap((d) => {
      const projection = projectDetail(d);
      const market = consensus(gameMarket(d.odds, "moneyline"));
      return projection && market ? [{ game: d.game, gap: compare(projection.homeWin, market.a) }] : [];
    })
    .sort((x, y) => Math.abs(y.gap.diff) - Math.abs(x.gap.diff))
    .slice(0, 5);

  if (!games.length) return <div className="mt-8"><Empty title="No upcoming games">Check back later.</Empty></div>;

  return (
    <>
      <Section title="Next up" action={<MoreLink href="/games">All games</MoreLink>}>
        <div className="grid gap-4 md:grid-cols-2">
          {games.slice(0, 6).map((d) => <GameCard key={d.game.id} detail={d} />)}
        </div>
      </Section>
      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
        <Section title="Where prices differ most" note="Moneylines with the widest payout difference between books.">
          <ul className="card overflow-hidden divide-y divide-line">
            {shopping.map((s) => (
              <li key={`${s.game.id}-${s.side}`}>
                <Link href={`/games/${s.game.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-raised">
                  <TeamBadge abbr={s.team.abbr} colors={teamColors(s.team)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{s.team.name}</span>
                    <span className="mt-1 block text-xs text-muted"><LeagueTag league={s.game.league} /> {s.best.bookName} vs {s.worst.bookName}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm tabular-nums">
                    <span className="font-semibold text-accent">{formatAmerican(s.best[s.side])}</span> vs {formatAmerican(s.worst[s.side])}
                    <span className="block text-xs text-muted">{pct(s.gain, 1)} more payout</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        {gaps.length ? <Section title="Where the model disagrees" note="Usually the simple model is missing something, so treat these as questions, not picks.">
          <ul className="card overflow-hidden divide-y divide-line">
            {gaps.map(({ game, gap }) => (
              <li key={game.id}>
                <Link href={`/games/${game.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-raised">
                  <TeamBadge abbr={game.home.abbr} colors={teamColors(game.home)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{game.home.name} to win</span>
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
      </div>
    </>
  );
}

export default function DashboardPage() {
  return (
    <>
      <p className="enter mb-4 flex items-center gap-2 text-lg font-bold tracking-tight md:hidden"><Logo className="size-7" />BetOrbit</p>
      <PageHeader title="Dashboard" action={<ThemeButton />} />
      <DashboardPerformance />
      <Suspense fallback={<div className="mt-8"><Loading /></div>}>
        <Slate />
      </Suspense>
    </>
  );
}
