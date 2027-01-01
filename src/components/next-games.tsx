import Link from "next/link";
import { atMine, bookLabel } from "@/lib/books";
import { bestBooks, gameMarket } from "@/lib/market";
import { bestPriceMove } from "@/lib/moves";
import { formatAmerican } from "@/lib/odds";
import { teamColors } from "@/lib/team-colors";
import type { GameDetail } from "@/lib/types";
import { LocalTime } from "./local-time";
import { PriceMove } from "./price-move";
import { TeamBadge } from "./team";
import { LeagueTag, MoreLink, Section } from "./ui";

/** The next few games, with the best price to win on each team. */
export function NextGames({ games, mine }: { games: GameDetail[]; mine: readonly string[] }) {
  return (
    <Section title="Next games" note={mine.length ? "The best price on each team to win, at your sportsbooks." : "The best price on each team to win."} action={<MoreLink href="/games">All games</MoreLink>}>
      <ul className="grid gap-3 md:grid-cols-2">
        {games.map(({ game, odds, previous }) => {
          const quotes = atMine(gameMarket(odds, "moneyline"), mine, (q) => q.bookName);
          const before = gameMarket(previous ?? [], "moneyline").filter((q) => quotes.some((x) => x.bookId === q.bookId));
          return (
            <li key={game.id} className="grid">
              <Link href={`/games/${game.id}`} className="card card-link block px-4 py-3">
                <span className="flex items-center justify-between gap-3 text-xs text-muted"><LeagueTag league={game.league} /><LocalTime iso={game.startsAt} /></span>
                {([["b", game.away], ["a", game.home]] as const).map(([side, team]) => {
                  const best = quotes.filter((q) => bestBooks(quotes, side, "moneyline").has(q.bookId));
                  // A sportsbook without an earlier price can't show a change.
                  const seen = quotes.filter((q) => before.some((x) => x.bookId === q.bookId));
                  const move = best.some((q) => seen.includes(q)) ? bestPriceMove(seen, before, side) : null;
                  return (
                    <span key={side} className="mt-2.5 flex items-center gap-3">
                      <TeamBadge abbr={team.abbr} colors={teamColors(team)} />
                      <span className="min-w-0 flex-1 text-sm leading-snug font-medium">{team.name}</span>
                      {best.length ? (
                        <span className="shrink-0 text-right leading-tight">
                          <span className="block font-semibold text-accent tabular-nums">{formatAmerican(best[0][side])}</span>
                          <span className="block text-xs text-muted">{best.length === 1 ? bookLabel(best[0].bookName, mine) : `${best.length} books`}</span>
                          {move ? <PriceMove move={move} was={formatAmerican(move.was.price)} /> : null}
                        </span>
                      ) : <span className="text-xs text-muted">No price yet</span>}
                    </span>
                  );
                })}
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
