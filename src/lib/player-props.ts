import type { PropRow } from "./prop-row";

export interface PlayerProps {
  key: string;
  player: string;
  team: string;
  props: PropRow[];
}

/** One entry per player, those with the most props first, since books list more for the biggest names. */
export function groupByPlayer(rows: PropRow[]): PlayerProps[] {
  const players = new Map<string, PlayerProps>();
  for (const r of rows) {
    const key = `${r.player}|${r.team}`;
    const entry = players.get(key) ?? { key, player: r.player, team: r.team, props: [] };
    entry.props.push(r);
    players.set(key, entry);
  }
  return [...players.values()].sort((x, y) => y.props.length - x.props.length || x.player.localeCompare(y.player));
}

export const propSelection = (player: string, side: "over" | "under", line: number, stat: string) => `${player} ${side} ${line} ${stat.toLowerCase()}`;
