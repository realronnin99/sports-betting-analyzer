import Link from "next/link";
import { pct } from "@/lib/format";
import { consensus, gameMarket } from "@/lib/market";
import { flip, projectDetail } from "@/lib/model/game";
import { formatLine } from "@/lib/odds";
import type { GameDetail } from "@/lib/types";
import { LocalTime } from "./local-time";
import { LeagueTag, Probability } from "./ui";

export function GameCard({ detail }: { detail: GameDetail }) {
  const { game, odds } = detail;
  const projection = projectDetail(detail);
  const ml = consensus(gameMarket(odds, "moneyline"));
  const spread = consensus(gameMarket(odds, "spread"));
  const total = consensus(gameMarket(odds, "total"));
  const rows = [
    { team: game.away, model: projection && flip(projection.homeWin), market: ml && 1 - ml.a, score: projection?.awayScore },
    { team: game.home, model: projection?.homeWin, market: ml?.a, score: projection?.homeScore },
  ];
  return (
    <Link href={`/games/${game.id}`} className="card block p-4 transition-colors hover:border-muted">
      <div className="flex items-center justify-between gap-3 text-xs text-muted">
        <LeagueTag league={game.league} />
        <LocalTime iso={game.startsAt} />
      </div>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th scope="col" className="pb-1 text-left font-normal">Win chance</th>
            {projection ? <th scope="col" className="pb-1 text-right font-normal">Model (80% range)</th> : null}
            <th scope="col" className="w-16 pb-1 text-right font-normal">Market</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ team, model, market }) => (
            <tr key={team.id}>
              <th scope="row" className="py-1.5 pr-2 text-left font-medium">
                {team.name}
                {team.id === game.home.id ? <span className="ml-1.5 text-xs font-normal text-muted">home</span> : null}
              </th>
              {model ? <td className="whitespace-nowrap py-1.5 text-right"><Probability value={model} /></td> : null}
              <td className="py-1.5 text-right tabular-nums text-muted">{market != null ? pct(market) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
        {spread?.line !== undefined ? <>Spread {game.home.abbr} {formatLine(spread.line)}</> : "No spread"}
        <span className="mx-2">·</span>
        {total?.line !== undefined ? <>Total {total.line}</> : "No total"}
        {projection ? <><span className="mx-2">·</span>Projected {rows.map((r) => r.score!.toFixed(1)).join("–")}</> : null}
      </p>
    </Link>
  );
}
