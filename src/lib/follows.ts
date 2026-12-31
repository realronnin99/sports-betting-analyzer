import { schoolOf } from "./team-colors";
import { normalize } from "./team-names";
import { LEAGUE_IDS, type LeagueId } from "./types";

/** A followed team. Schools use the name in place of an abbreviation, as games do. */
export interface TeamRef {
  league: LeagueId;
  abbr: string;
}

export const teamRef = ({ league, abbr }: TeamRef): TeamRef => ({ league, abbr });

export interface Follows {
  teams: TeamRef[];
  updatedAt: string;
}

export const MAX_FOLLOWS = 60;

/** Following a school covers both its football and basketball teams. */
export const teamKey = ({ league, abbr }: TeamRef): string =>
  league === "ncaaf" || league === "ncaab" ? `ncaa ${schoolOf(abbr) ?? normalize(abbr)}` : `${league} ${abbr}`;

const isTeamRef = (x: unknown): x is TeamRef => {
  const t = x as TeamRef | null;
  return typeof t === "object" && t !== null && LEAGUE_IDS.some((l) => l === t.league) && typeof t.abbr === "string" && t.abbr.length > 0 && t.abbr.length <= 60;
};

export function isFollows(x: unknown): x is Follows {
  const f = x as Follows | null;
  return typeof f === "object" && f !== null && Array.isArray(f.teams) && f.teams.length <= MAX_FOLLOWS && f.teams.every(isTeamRef) && typeof f.updatedAt === "string" && !Number.isNaN(Date.parse(f.updatedAt));
}

export function toggleTeam(teams: TeamRef[], team: TeamRef): TeamRef[] {
  const key = teamKey(team);
  return teams.some((t) => teamKey(t) === key) ? teams.filter((t) => teamKey(t) !== key) : [...teams, { league: team.league, abbr: team.abbr }];
}

/** Moves items about followed teams to the front, keeping the order within each group. */
export function splitByFollowed<T>(items: T[], followed: ReadonlySet<string>, teamsOf: (item: T) => TeamRef[]): [followed: T[], rest: T[]] {
  const isMine = (item: T) => teamsOf(item).some((t) => followed.has(teamKey(t)));
  return followed.size ? [items.filter(isMine), items.filter((i) => !isMine(i))] : [[], items];
}
