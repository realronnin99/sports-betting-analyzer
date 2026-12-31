import { TeamPicker, type PickerTeam } from "@/components/team-picker";
import { proTeams } from "@/lib/data/live/teams";
import { getProvider } from "@/lib/data";
import { listGamesOrNull } from "@/lib/data/request";
import { teamKey } from "@/lib/follows";
import { LEAGUES } from "@/lib/leagues";
import { SCHOOLS } from "@/lib/schools";
import { teamColors } from "@/lib/team-colors";

/** Every team that can be followed, by league. */
export async function TeamList() {
  const { isSimulated } = getProvider().info;
  const games = (await listGamesOrNull()) ?? [];
  const schools = new Map<string, PickerTeam>();
  // Sample games use short codes, so only the schools in them can be matched.
  if (!isSimulated) for (const { name, isPopular } of SCHOOLS) schools.set(teamKey({ league: "ncaaf", abbr: name }), { league: "ncaaf", abbr: name, name, colors: teamColors({ league: "ncaaf", abbr: name, name }), isExtra: !isPopular });
  for (const team of games.flatMap(({ game }) => [game.away, game.home])) {
    if ((team.league !== "ncaaf" && team.league !== "ncaab") || schools.has(teamKey(team))) continue;
    schools.set(teamKey(team), { league: team.league, abbr: team.abbr, name: team.abbr, colors: teamColors(team), isExtra: !isSimulated });
  }
  const pro = proTeams().map(({ league, teams }) => ({
    label: LEAGUES[league].label,
    teams: teams.map((t): PickerTeam => ({ league, ...t, colors: teamColors({ league, ...t }) })).sort((x, y) => x.name.localeCompare(y.name)),
  }));
  const college = { label: "College", note: "Following a school covers football and basketball.", teams: [...schools.values()].sort((x, y) => x.name.localeCompare(y.name)) };
  return <TeamPicker groups={[...pro, college]} />;
}
