import { LEAGUE_IDS, type LeagueId } from "./types";

export interface LeagueInfo {
  id: LeagueId;
  label: string;
  scoreUnit: string;
  spreadLabel: string;
  /**
   * Round-number modelling assumptions, NOT measured values. Replace them with
   * values fitted to real results before relying on any projection.
   */
  avgScore: number;
  marginSd: number;
  totalSd: number;
  homeAdvantage: number;
}

export const LEAGUES: Record<LeagueId, LeagueInfo> = {
  nfl: { id: "nfl", label: "NFL", scoreUnit: "points", spreadLabel: "Spread", avgScore: 22.5, marginSd: 13.5, totalSd: 13.5, homeAdvantage: 1.8 },
  nba: { id: "nba", label: "NBA", scoreUnit: "points", spreadLabel: "Spread", avgScore: 114, marginSd: 13, totalSd: 18, homeAdvantage: 2.2 },
  mlb: { id: "mlb", label: "MLB", scoreUnit: "runs", spreadLabel: "Run line", avgScore: 4.5, marginSd: 4.3, totalSd: 4.4, homeAdvantage: 0.2 },
  nhl: { id: "nhl", label: "NHL", scoreUnit: "goals", spreadLabel: "Puck line", avgScore: 3.1, marginSd: 2.5, totalSd: 2.4, homeAdvantage: 0.2 },
  ncaaf: { id: "ncaaf", label: "NCAA Football", scoreUnit: "points", spreadLabel: "Spread", avgScore: 27, marginSd: 16, totalSd: 17, homeAdvantage: 2.5 },
  ncaab: { id: "ncaab", label: "NCAA Basketball", scoreUnit: "points", spreadLabel: "Spread", avgScore: 73, marginSd: 11.5, totalSd: 16, homeAdvantage: 3 },
};

export const LEAGUE_LIST = LEAGUE_IDS.map((id) => LEAGUES[id]);

export function parseLeague(value: unknown): LeagueId | undefined {
  return LEAGUE_IDS.find((id) => id === value);
}
