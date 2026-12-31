import { TeamPicker, type PickerTeam } from "@/components/team-picker";
import { proTeams } from "@/lib/data/live/teams";
import { listGamesOrNull } from "@/lib/data/request";
import { teamKey } from "@/lib/follows";
import { LEAGUES } from "@/lib/leagues";
import { teamColors } from "@/lib/team-colors";

/** Every team that can be followed, by league. */
export async function TeamList() {
  const games = (await listGamesOrNull()) ?? [];
  const schools = new Map<string, PickerTeam>();
  for (const team of games.flatMap(({ game }) => [game.away, game.home])) {
    if (team.league !== "ncaaf" && team.league !== "ncaab") continue;
    schools.set(teamKey(team), { league: team.league, abbr: team.abbr, name: team.abbr, colors: teamColors(team) });
  }
  const pro = proTeams().map(({ league, teams }) => ({
    label: LEAGUES[league].label,
    teams: teams.map((t): PickerTeam => ({ league, ...t, colors: teamColors({ league, ...t }) })).sort((x, y) => x.name.localeCompare(y.name)),
  }));
  const college = { label: "College", note: "Schools with games coming up. Following one covers football and basketball.", teams: [...schools.values()].sort((x, y) => x.name.localeCompare(y.name)) };
  return <TeamPicker groups={[...pro, college]} />;
}
