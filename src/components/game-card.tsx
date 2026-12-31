import Link from "next/link";
import { pct } from "@/lib/format";
import { consensus, gameMarket } from "@/lib/market";
import { flip, projectDetail } from "@/lib/model/game";
import { isFight } from "@/lib/matchup";
import { formatLine } from "@/lib/odds";
import { teamColors } from "@/lib/team-colors";
import type { GameDetail } from "@/lib/types";
import { LocalTime } from "./local-time";
import { PriceAge } from "./price-age";
import { PricesDue } from "./prices-due";
import { matchupTint, TeamBadge, WinBar } from "./team";
import { LeagueTag, Probability } from "./ui";

export function GameCard({ detail }: { detail: GameDetail }) {
  const { game, odds } = detail;
  const projection = projectDetail(detail);
  const ml = consensus(gameMarket(odds, "moneyline"));
  const spread = consensus(gameMarket(odds, "spread"));
  const total = consensus(gameMarket(odds, "total"));
  const [awayColors, homeColors] = [teamColors(game.away), teamColors(game.home)];
  const rows = [
    { team: game.away, colors: awayColors, model: projection && flip(projection.homeWin), market: ml && 1 - ml.a },
    { team: game.home, colors: homeColors, model: projection?.homeWin, market: ml?.a },
  ];
  const facts = [
    ...(spread?.line !== undefined ? [{ label: "Spread", value: `${game.home.abbr} ${formatLine(spread.line)}` }] : []),
    ...(total?.line !== undefined ? [{ label: "Total", value: String(total.line) }] : []),
    ...(projection ? [{ label: "Projected", value: `${projection.awayScore.toFixed(1)}–${projection.homeScore.toFixed(1)}` }] : []),
  ];
  return (
    <Link href={`/games/${game.id}`} className="card card-link block p-4" style={matchupTint(awayColors, homeColors)}>
      <div className="flex items-center justify-between gap-3 text-xs text-muted">
        <LeagueTag league={game.league} />
        <LocalTime iso={game.startsAt} />
      </div>
      {detail.isPossible ? <p className="mt-3 text-sm text-warn">Only happens if both teams advance.</p> : null}
      <div className="mt-3 flex flex-wrap items-baseline justify-end gap-x-3 gap-y-1">
        {odds.length ? <PriceAge at={detail.pricesAt} more={detail.more} className="mr-auto" /> : null}
        <p className="text-right text-xs text-muted">{odds.length ? "Chance to win the game" : <PricesDue at={detail.pricesDue} />}</p>
      </div>
      <div className="mt-1 grid gap-3">
        {rows.map(({ team, colors, model, market }) => (
          <div key={team.id} className="flex items-center gap-3">
            <TeamBadge abbr={team.abbr} colors={colors} />
            <div className="min-w-0 flex-1">
              <p className="font-medium leading-snug">{team.name}</p>
              {isFight(game) ? null : <p className="mt-0.5 text-xs text-muted">{team.id === game.home.id ? "Home" : "Away"}{model ? <> · Model <Probability value={model} /></> : null}</p>}
            </div>
            <p className={`text-xl font-semibold tabular-nums ${market != null && market < 0.5 ? "text-muted" : ""}`}>{market != null ? pct(market) : "–"}</p>
          </div>
        ))}
      </div>
      {ml ? <div className="mt-3"><WinBar away={{ name: game.away.name, colors: awayColors }} home={{ name: game.home.name, colors: homeColors }} homeChance={ml.a} /></div> : null}
      {facts.length ? <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {facts.map((f) => <div key={f.label}><dt className="text-xs text-muted">{f.label}</dt><dd className="mt-0.5 font-medium tabular-nums">{f.value}</dd></div>)}
      </dl> : null}
    </Link>
  );
}
