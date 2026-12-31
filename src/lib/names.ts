import { proTeam, shortName } from "./data/live/teams";
import { schoolOf } from "./team-colors";
import type { LeagueId } from "./types";

/** Matches names that different sources write differently. */
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Whether text such as "BUF", "BUF Bills" or "Georgia" means the team with this full name. */
export function isTeam(league: LeagueId, text: string, fullName: string): boolean {
  if (league === "mma") {
    const [said, full, last] = [text, fullName, shortName(league, fullName)].map(plain);
    return said === full || said === last || said === `${full[0]} ${last}`;
  }
  if (league !== "ncaaf" && league !== "ncaab") {
    const team = proTeam(league, fullName);
    return team !== null && proTeam(league, text) === team;
  }
  // Schools must match exactly: "Georgia" isn't "Georgia Tech".
  const key = (s: string) => plain(s).replace(/ st$/, " state").replace(/ st /g, " state ");
  return key(text) === key(fullName) || key(text) === key(shortName(league, fullName)) || (schoolOf(text) !== null && schoolOf(text) === schoolOf(fullName));
}

export function samePlayer(a: string, b: string): boolean {
  const key = (s: string) => plain(s.replace(/['’.]/g, "")).replace(/ (jr|sr|ii|iii|iv)$/, "").replaceAll(" ", "");
  return key(a) === key(b);
}

const STAT_ALIASES: Record<string, string> = {
  "passing touchdowns": "passing tds", "passing td": "passing tds", threes: "three pointers", "three pointers made": "three pointers", "3 pointers": "three pointers", "3 pointers made": "three pointers", "3 point field goals": "three pointers",
  "pts reb ast": "points rebounds assists", pra: "points rebounds assists", "pass yds": "passing yards", "rush yds": "rushing yards", "rec yds": "receiving yards", "strikeouts thrown": "strikeouts pitcher", "goalie saves": "saves", sog: "shots on goal",
};
export function sameStat(a: string, b: string): boolean {
  const key = (s: string) => {
    const t = plain(s).replace(/\b(o u|over under|milestones|alternate|alt|player)\b/g, "").replace(/\s+/g, " ").trim();
    return STAT_ALIASES[t] ?? t;
  };
  return key(a) === key(b);
}
