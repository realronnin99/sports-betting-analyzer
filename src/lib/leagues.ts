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
  wnba: { id: "wnba", label: "WNBA", scoreUnit: "points", spreadLabel: "Spread", avgScore: 82, marginSd: 12, totalSd: 15, homeAdvantage: 2 },
  // Fights have no scores to model.
  mma: { id: "mma", label: "UFC/MMA", scoreUnit: "rounds", spreadLabel: "Spread", avgScore: 0, marginSd: 1, totalSd: 1, homeAdvantage: 0 },
};

/** In the order they're shown. */
export const LEAGUE_LIST = (["nfl", "nba", "mlb", "nhl", "mma", "ncaaf", "ncaab", "wnba"] as const).map((id) => LEAGUES[id]);
/** Leagues played in games by teams. */
export const TEAM_LEAGUES = LEAGUE_LIST.filter((l) => l.id !== "mma");
/** The free SportsGameOdds plan, which props and final scores come from, leaves out the WNBA. */
export const PROP_LEAGUES = TEAM_LEAGUES.filter((l) => l.id !== "wnba");

export function parseLeague(value: unknown): LeagueId | undefined {
  return LEAGUE_IDS.find((id) => id === value);
}
