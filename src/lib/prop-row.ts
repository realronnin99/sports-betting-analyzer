import { consensus, propMarket } from "./market";
import { hitRate, projectProp } from "./model/prop";
import type { ProbabilityEstimate } from "./model/game";
import type { LeagueId, PropMarket } from "./types";

/** The slim version of a prop sent to the browser for lists. */
export interface PropRow {
  id: string;
  player: string;
  position: string;
  team: string;
  matchup: string;
  league: LeagueId;
  stat: string;
  line: number | null;
  marketOver: number | null;
  projection: number | null;
  modelOver: ProbabilityEstimate | null;
  last10: { overs: number; decided: number } | null;
}

export function toPropRow(p: PropMarket): PropRow {
  const market = consensus(propMarket(p.odds));
  const projection = projectProp(p.kind, p.log);
  const line = market?.line ?? null;
  const recent = line === null ? null : hitRate("Last 10", p.log.slice(0, 10), line);
  return {
    id: p.id,
    player: p.player.name,
    position: p.player.position,
    team: p.player.team.abbr,
    matchup: `${p.game.away.abbr} @ ${p.game.home.abbr}`,
    league: p.game.league,
    stat: p.stat,
    line,
    marketOver: market?.a ?? null,
    projection: projection?.mean ?? null,
    modelOver: projection && line !== null ? projection.over(line) : null,
    last10: recent && { overs: recent.overs, decided: recent.games - recent.pushes },
  };
}
