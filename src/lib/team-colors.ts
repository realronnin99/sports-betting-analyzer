import type { LeagueId } from "./types";

/** One recognizable color per pro team, picked to show up on a dark background. */
const COLORS: Partial<Record<LeagueId, string>> = {
  nfl: "ARI b0063a,ATL c8102e,BAL 5a3fa0,BUF 1f5fd0,CAR 0085ca,CHI c83803,CIN fb4f14,CLE a5501c,DAL 3b6fb5,DEN fb4f14,DET 0076b6,GB 2f7a52,HOU b52034,IND 2a5db0,JAX 0f8296,KC e31837,LV a5acaf,LAC 0080c6,LAR 2a5fd0,MIA 008e97,MIN 6f3fb0,NE c60c30,NO d3bc8d,NYG 2b50b5,NYJ 1f8a5b,PHI 0f7078,PIT ffb612,SF c02020,SEA 69be28,TB d50a0a,TEN 4b92db,WAS 8a2432",
  nba: "ATL e03a3e,BOS 007a3d,BKN c4ced4,CHA 1d8ca0,CHI ce1141,CLE a01848,DAL 0062cc,DEN fec524,DET c8102e,GSW ffc72c,HOU ce1141,IND fdbb30,LAC 2a6fc9,LAL 7a3fae,MEM 5d76a9,MIA b81440,MIL 1f7a45,MIN 3a7cb8,NOP c8a56a,NYK f58426,OKC 0a8fd4,ORL 0077c0,PHI 1a6fc4,PHX e56020,POR e03a3e,SAC 7a4bb0,SAS c4ced4,TOR ce1141,UTA 7a5bc0,WAS e31837",
  mlb: "ARI a71930,ATL ce1141,BAL df4601,BOS c62033,CHC 1f56c0,CWS c4ced4,CIN c6011f,CLE e31937,COL 6b4aa0,DET fa4616,HOU eb6e1f,KC 2a66c0,LAA ba0021,LAD 1a6fc4,MIA 00a3e0,MIL ffc52f,MIN d31145,NYM ff5910,NYY 3a62a8,ATH efb21e,PHI e81828,PIT fdb827,SD ffc425,SF fd5a1e,SEA 0f8080,STL c41e3a,TB 8fbce6,TEX 2a5fc0,TOR 1d5fd0,WSH ab0003",
  nhl: "ANA f47a38,BOS fcb514,BUF 2a5fd0,CGY d2001c,CAR ce1126,CHI cf0a2c,COL 9a3450,CBJ 3a66b0,DAL 0f8a5f,DET ce1126,EDM ff4c00,FLA c8102e,LAK a2aaad,MIN 2a7a50,MTL af1e2d,NSH ffb81c,NJD ce1126,NYI f47d30,NYR 2a5fd0,OTT da1a32,PHI f74902,PIT fcb514,SJS 0a8a98,SEA 68c4d4,STL 2a66c8,TBL 2a62c0,TOR 2a5fc0,UTA 71afe5,VAN 2a80b8,VGK b4975a,WSH c8102e,WPG 3a72b8",
};

const LOOKUP = Object.fromEntries(
  Object.entries(COLORS).map(([league, list]) => [league, Object.fromEntries(list.split(",").map((t) => { const [abbr, hex] = t.split(" "); return [abbr, `#${hex}`]; }))]),
) as Partial<Record<LeagueId, Record<string, string>>>;

/** null for college teams, which have no color on file. */
export const teamColor = (league: LeagueId, abbr: string): string | null => LOOKUP[league]?.[abbr] ?? null;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Whichever of black or white reads better on the color. */
export const inkOn = (hex: string) => (luminance(hex) > 0.179 ? "#000000" : "#ffffff");

/** Whether two teams' colors would be hard to tell apart side by side. */
export function tooSimilar(a: string, b: string): boolean {
  const [x, y] = [channels(a), channels(b)];
  return Math.hypot(...x.map((v, i) => v - y[i])) < 100;
}

/** Fits a badge: "KC" as is, "Michigan State" as "MS", "Alabama" as "ALA". */
export function badgeText(abbr: string): string {
  if (abbr.length <= 4) return abbr.toUpperCase();
  const words = abbr.split(/[\s-]+/).filter((w) => /^[A-Za-z]/.test(w));
  return (words.length > 1 ? words.map((w) => w[0]).join("") : abbr).slice(0, 3).toUpperCase();
}
