import { samePlayer } from "./names";

export const STATUSES = ["Out", "Doubtful", "Questionable"] as const;
export type GameStatus = (typeof STATUSES)[number];
export type Practice = "missed" | "limited" | "full";

export interface Injury {
  team: string;
  player: string;
  position: string;
  /** What's hurt, or why they rested. Empty when the team didn't say. */
  reason: string;
  /** Left empty until the team rules on the game, and after that for anyone expected to play. */
  status: GameStatus | null;
  /** How much they took part in the latest practice. */
  practice: Practice | null;
}

/** One game's reports. A team is missing until its first report of the week. */
export interface InjuryReport {
  teams: Record<string, Injury[]>;
  updatedAt: string | null;
}

/** The team's ruling if there is one, otherwise the latest practice. */
export const injuryLabel = ({ status, practice }: Pick<Injury, "status" | "practice">): string =>
  status ?? (practice === "missed" ? "Missed practice" : practice === "limited" ? "Limited practice" : practice === "full" ? "Practiced fully" : "Listed");

const FIRST = ["QB", "RB", "WR", "TE"];
const rank = (i: Injury) => (i.status ? STATUSES.indexOf(i.status) : i.practice === "missed" ? 3 : i.practice === "limited" ? 4 : 5) * 10 + (FIRST.indexOf(i.position) + 1 || FIRST.length + 1);

/** Players who may not play, most doubtful first. Those who practiced fully without a ruling are left out. */
export const concerns = (list: Injury[]): Injury[] =>
  list.filter((i) => i.status || i.practice === "missed" || i.practice === "limited").sort((x, y) => rank(x) - rank(y) || x.player.localeCompare(y.player));

export const injuryOf = (report: InjuryReport | null | undefined, team: string | undefined, player: string): Injury | null =>
  (team && report?.teams[team]?.find((i) => samePlayer(i.player, player))) || null;
