import type { TeamColors } from "./color";
import { COLLEGE } from "./college-colors";
import { normalize } from "./team-names";
import type { LeagueId, Team } from "./types";

/**
 * Teams' published primary and secondary colors. Based on the nflverse, mlbplotR,
 * resolve-team (NBA) and @nhl-api/teams datasets, updated for later rebrands.
 */
const PRO: Partial<Record<LeagueId, string>> = {
  nfl: "ARI 97233f 000000,ATL a71930 000000,BAL 241773 9e7c0c,BUF 00338d c60c30,CAR 0085ca 000000,CHI 0b162a e64100,CIN fb4f14 000000,CLE 311d00 ff3c00,DAL 002244 b0b7bc,DEN fb4f14 002244,DET 0076b6 b0b7bc,GB 203731 ffb612,HOU 03202f a71930,IND 002c5f a5acaf,JAX 006778 d7a22a,KC e31837 ffb612,LV 000000 a5acaf,LAC 007bc7 ffc20e,LAR 003594 ffd100,MIA 008e97 f58220,MIN 4f2683 ffc62f,NE 002244 c60c30,NO d3bc8d 000000,NYG 0b2265 a71930,NYJ 115740 ffffff,PHI 004c54 a5acaf,PIT 000000 ffb612,SF aa0000 b3995d,SEA 002244 69be28,TB d50a0a 34302b,TEN 4495d2 d50a0a,WAS 5a1414 ffb612",
  nba: "ATL c8102e fdb927,BOS 007a33 ba9653,BKN 000000 ffffff,CHA 1d1160 00788c,CHI ce1141 000000,CLE 860038 fdbb30,DAL 00538c b8c4ca,DEN 0e2240 fec524,DET c8102e 1d42ba,GSW 1d428a ffc72c,HOU ce1141 000000,IND 002d62 fdbb30,LAC 0c2340 c8102e,LAL 552583 fdb927,MEM 5d76a9 12173f,MIA 98002e f9a01b,MIL 00471b eee1c6,MIN 0c2340 7ac143,NOP 002b5c e31837,NYK 006bb6 f58426,OKC 007ac1 ef3b24,ORL 0077c0 c4ced4,PHI 006bb6 ed174c,PHX 1d1160 e56020,POR e03a3e 000000,SAC 5a2d81 63727a,SAS 000000 c4ced4,TOR ce1141 000000,UTA 5b2b82 6caedf,WAS 002b5c e31837",
  mlb: "ARI a71930 30ced8,ATL ce1141 13274f,BAL df4601 000000,BOS bd3039 0c2340,CHC 0e3386 cc3433,CWS 27251f c4ced4,CIN c6011f 000000,CLE 0c2340 e31937,COL 33006f c4ced4,DET 0c2340 fa4616,HOU 002d62 eb6e1f,KC 004687 bd9b60,LAA ba0021 003263,LAD 005a9c ef3e42,MIA 00a3e0 ef3340,MIL 12284b ffc52f,MIN 002b5c d31145,NYM 002d72 ff5910,NYY 0c2340 c4ced3,ATH 003831 efb21e,PHI e81828 002d72,PIT 27251f fdb827,SD 2f241d ffc425,SF fd5a1e 27251f,SEA 0c2c56 005c5c,STL c41e3a 0c2340,TB 092c5c 8fbce6,TEX 003278 c0111f,TOR 134a8e e8291c,WSH ab0003 14225a",
  nhl: "ANA fc4c02 b9975b,BOS ffb81c 000000,BUF 003087 ffb81c,CGY c8102e f1be48,CAR cc0000 000000,CHI cf0a2c 000000,COL 6f263d 236192,CBJ 002654 ce1126,DAL 006847 8f8f8c,DET ce1126 ffffff,EDM 041e42 ff4c00,FLA c8102e 041e42,LAK 111111 a2aaad,MIN 154734 a6192e,MTL af1e2d 192168,NSH ffb81c 041e42,NJD ce1126 000000,NYI 00539b f47d30,NYR 0038a8 c31126,OTT c8102e c69214,PHI f74902 000000,PIT 000000 fcb514,SJS 006d75 ea7200,SEA 001628 99d9d9,STL 002f87 fcb514,TBL 002868 ffffff,TOR 00205b ffffff,UTA 010101 6dace4,VAN 00205b 00843d,VGK b4975a 333f42,WSH c8102e 041e42,WPG 041e42 ac162c",
  wnba: "ATL c8102e 418fde,CHI 418fde ffcd00,DAL 002b5c c4d600,GSV b38fcf 000000,HOU c8102e 0c2340,IND 002d62 e03a3e,LVA 000000 a7a8aa,LAS 552583 fdb927,MIN 266092 79bc43,NYL 6eceb2 000000,PHX 201747 cb6015,POR c8102e 5b3427,SEA 2c5234 fee11a,TOR 6f263d 8bb8e8,WAS e03a3e 002b5c",
};

const pro = new Map(
  Object.entries(PRO).flatMap(([league, list]) => list.split(",").map((t) => {
    const [abbr, a, b] = t.split(" ");
    return [`${league} ${abbr}`, [`#${a}`, `#${b}`]] as [string, TeamColors];
  })),
);

const college = new Map(
  COLLEGE.trim().split("\n").flatMap((line) => {
    const [names, colors] = line.split("=");
    const [a, b] = colors.split(",");
    const all = names.split("|");
    return all.map((n) => [n, { school: all[0], colors: [`#${a}`, `#${b}`] }] as [string, { school: string; colors: TeamColors }]);
  }),
);

/** Words that make a longer name a different school, so "Michigan Tech" isn't Michigan. */
const OTHER_SCHOOL = /^(state|tech|am|a|at|southern|northern|eastern|western|central|christian|international|atlantic|baptist|valley|city|upstate|oh|md|pa|ny|college|commerce|corpus)$/;

/** Longest school name that starts the text, leaving only a mascot. */
function findSchool(name: string) {
  const words = normalize(name).split(" ");
  for (let n = words.length; n > 0; n--) {
    const found = college.get(words.slice(0, n).join(" "));
    if (found) return n < words.length && OTHER_SCHOOL.test(words[n]) ? null : found;
  }
  return null;
}

/** One name per school, so "USC Trojans", "USC" and "Southern California" all match. null when it isn't in the list. */
export const schoolOf = (name: string): string | null => findSchool(name)?.school ?? null;

/** Whether the text is a school and nothing more, as in "Ole Miss" but not "Ole Miss Rebels". */
export const isSchoolOnly = (name: string): boolean => college.has(normalize(name));

/** null only for a school that isn't in the list. */
export const teamColors = ({ league, abbr, name }: Pick<Team, "league" | "abbr" | "name">): TeamColors | null =>
  league === "ncaaf" || league === "ncaab" ? findSchool(name)?.colors ?? null : (pro.get(`${league} ${abbr}`) ?? null);
