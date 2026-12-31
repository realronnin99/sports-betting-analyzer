import { isSchoolOnly } from "../../team-colors";
import type { LeagueId } from "../../types";

/** Standard abbreviations, keyed by the last word(s) of the team name. */
const PRO: Partial<Record<LeagueId, string>> = {
  nfl: "Cardinals ARI,Falcons ATL,Ravens BAL,Bills BUF,Panthers CAR,Bears CHI,Bengals CIN,Browns CLE,Cowboys DAL,Broncos DEN,Lions DET,Packers GB,Texans HOU,Colts IND,Jaguars JAX,Chiefs KC,Raiders LV,Chargers LAC,Rams LAR,Dolphins MIA,Vikings MIN,Patriots NE,Saints NO,Giants NYG,Jets NYJ,Eagles PHI,Steelers PIT,49ers SF,Seahawks SEA,Buccaneers TB,Titans TEN,Commanders WAS",
  nba: "Hawks ATL,Celtics BOS,Nets BKN,Hornets CHA,Bulls CHI,Cavaliers CLE,Mavericks DAL,Nuggets DEN,Pistons DET,Warriors GSW,Rockets HOU,Pacers IND,Clippers LAC,Lakers LAL,Grizzlies MEM,Heat MIA,Bucks MIL,Timberwolves MIN,Pelicans NOP,Knicks NYK,Thunder OKC,Magic ORL,76ers PHI,Suns PHX,Blazers POR,Kings SAC,Spurs SAS,Raptors TOR,Jazz UTA,Wizards WAS",
  mlb: "Diamondbacks ARI,Braves ATL,Orioles BAL,Red Sox BOS,Cubs CHC,White Sox CWS,Reds CIN,Guardians CLE,Rockies COL,Tigers DET,Astros HOU,Royals KC,Angels LAA,Dodgers LAD,Marlins MIA,Brewers MIL,Twins MIN,Mets NYM,Yankees NYY,Athletics ATH,Phillies PHI,Pirates PIT,Padres SD,Giants SF,Mariners SEA,Cardinals STL,Rays TB,Rangers TEX,Blue Jays TOR,Nationals WSH",
  nhl: "Ducks ANA,Bruins BOS,Sabres BUF,Flames CGY,Hurricanes CAR,Blackhawks CHI,Avalanche COL,Blue Jackets CBJ,Stars DAL,Red Wings DET,Oilers EDM,Panthers FLA,Kings LAK,Wild MIN,Canadiens MTL,Predators NSH,Devils NJD,Islanders NYI,Rangers NYR,Senators OTT,Flyers PHI,Penguins PIT,Sharks SJS,Kraken SEA,Blues STL,Lightning TBL,Maple Leafs TOR,Mammoth UTA,Canucks VAN,Golden Knights VGK,Capitals WSH,Jets WPG",
  // For 2027, when the Connecticut Sun become the Houston Comets.
  wnba: "Dream ATL,Sky CHI,Wings DAL,Valkyries GSV,Comets HOU,Fever IND,Aces LVA,Sparks LAS,Lynx MIN,Liberty NYL,Mercury PHX,Fire POR,Storm SEA,Tempo TOR,Mystics WAS",
};

const LOOKUP = Object.entries(PRO).map(([league, list]) => ({
  league,
  teams: list.split(",").map((t) => ({ suffix: t.slice(0, t.lastIndexOf(" ")), abbr: t.slice(t.lastIndexOf(" ") + 1) })),
}));

/** Every pro team, by league, with the last part of its name. */
export const proTeams = () => LOOKUP.map(({ league, teams }) => ({ league: league as LeagueId, teams: teams.map((t) => ({ abbr: t.abbr, name: t.suffix })) }));

/** Names such as "Sky" and "Fire" are too common to trust without their city. */
const WNBA_CITIES: Record<string, string> = { ATL: "atlanta", CHI: "chicago", DAL: "dallas", GSV: "golden state", HOU: "houston", IND: "indiana", LVA: "las vegas", LAS: "los angeles", MIN: "minnesota", NYL: "new york", PHX: "phoenix", POR: "portland", SEA: "seattle", TOR: "toronto", WAS: "washington" };

/** Leagues with a pro team named in the text, once per team. */
export function teamsIn(text: string): LeagueId[] {
  const padded = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  return LOOKUP.flatMap(({ league, teams }) => teams.filter((t) => padded.includes(` ${league === "wnba" ? `${WNBA_CITIES[t.abbr]} ` : ""}${t.suffix.toLowerCase()} `)).map(() => league as LeagueId));
}

/** Other codes in common use, only trusted when they stand alone. */
const ALIASES: Partial<Record<LeagueId, Record<string, string>>> = {
  nfl: { jac: "JAX", la: "LAR", wsh: "WAS" },
  nba: { sa: "SAS", gs: "GSW", ny: "NYK", no: "NOP", pho: "PHX", brk: "BKN", bk: "BKN", cho: "CHA", wsh: "WAS", utah: "UTA" },
  mlb: { chw: "CWS", was: "WSH", az: "ARI", oak: "ATH", wsn: "WSH" },
  nhl: { tb: "TBL", sj: "SJS", la: "LAK", nj: "NJD", mon: "MTL", clb: "CBJ", was: "WSH", utah: "UTA", veg: "VGK" },
  wnba: { lv: "LVA", la: "LAS", ny: "NYL", gs: "GSV", gsw: "GSV", pho: "PHX", wsh: "WAS" },
};

/** Abbreviation of the one pro team meant by "BUF", "BUF Bills" or "Buffalo Bills", else null. */
export function proTeam(league: LeagueId, text: string): string | null {
  const teams = LOOKUP.find((l) => l.league === league)?.teams ?? [];
  const words = text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const found = teams.filter((t) => words.endsWith(t.suffix.toLowerCase()) && /(^| )$/.test(words.slice(0, -t.suffix.length)));
  if (found.length) return found.length === 1 ? found[0].abbr : null;
  return teams.find((t) => t.abbr.toLowerCase() === words)?.abbr ?? ALIASES[league]?.[words] ?? null;
}

const TWO_WORD_MASCOT =
  /\s(Blue Devils|Tar Heels|Crimson Tide|Nittany Lions|Fighting \S+|Golden \S+|Red Raiders|Red Wolves|Red Storm|Red Foxes|Red Flash|Horned Frogs|Yellow Jackets|Demon Deacons|Sun Devils|Scarlet Knights|Green Wave|Mean Green|Black Knights|Black Bears|Blue Raiders|Blue Demons|Blue Hens|Blue Hose|Thundering Herd|Ragin' Cajuns|Rainbow Warriors|Wolf Pack|Big Red|Big Green|Great Danes|Purple Eagles|Purple Aces|Runnin' Bulldogs|Mountain Hawks|River Hawks|Delta Devils)$/i;

/** "Rafael dos Anjos" to "dos Anjos", "Khalil Rountree Jr." to "Rountree" */
function surname(name: string): string {
  const words = name.trim().replace(/,? (jr|sr|ii|iii|iv)\.?$/i, "").split(/\s+/);
  let first = words.length - 1;
  while (first > 1 && /^(da|das|de|del|della|der|di|do|dos|du|el|la|le|st|saint|van|von)\.?$/i.test(words[first - 1])) first--;
  return words.slice(first).join(" ");
}

/** Short label: a standard abbreviation for pro teams, the school name for colleges, a surname for fighters. */
export function shortName(league: LeagueId, name: string): string {
  if (league === "mma") return surname(name);
  const pro = LOOKUP.find((l) => l.league === league);
  if (pro) return pro.teams.find((t) => name === t.suffix || name.endsWith(` ${t.suffix}`))?.abbr ?? name;
  // One feed already leaves the mascot out, and "Ole Miss" mustn't become "Ole".
  if (isSchoolOnly(name)) return name;
  const trimmed = TWO_WORD_MASCOT.test(name) ? name.replace(TWO_WORD_MASCOT, "") : name.replace(/\s\S+$/, "");
  return trimmed || name;
}
