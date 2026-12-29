import { LEAGUES } from "../leagues";
import { mean, normalCdf, normalSplit, variance, Z80, type OutcomeSplit } from "../stats";
import type { GameDetail, LeagueId, TeamGameLog } from "../types";

export interface Range {
  lo: number;
  hi: number;
}

/** A probability plus the 80% range caused by not knowing true team strength. */
export interface ProbabilityEstimate extends Range {
  p: number;
}

export interface Distribution {
  mean: number;
  /** Uncertainty in the mean itself (limited sample of games). */
  se: number;
  /** Game-to-game randomness. */
  sd: number;
  /** 80% range of outcomes, combining both sources. */
  range: Range;
}

export interface GameProjection {
  homeScore: number;
  awayScore: number;
  /** Home minus away. */
  margin: Distribution;
  total: Distribution;
  homeWin: ProbabilityEstimate;
  sampleSize: number;
}

/** Games of "league average" blended into each team average. */
const PRIOR_GAMES = 6;
export const MIN_GAMES = 3;

function shrunk(values: number[], prior: number, fallbackVar: number) {
  const n = values.length;
  const w = n / (n + PRIOR_GAMES);
  const v = Math.max(variance(values), fallbackVar * 0.5);
  return { value: prior + w * (mean(values) - prior), varOfMean: (w * w * v) / n };
}

function distribution(mu: number, se: number, sd: number): Distribution {
  const spread = Z80 * Math.hypot(se, sd);
  return { mean: mu, se, sd, range: { lo: mu - spread, hi: mu + spread } };
}

/**
 * Transparent baseline model: each side's expected score comes from its own
 * scoring average and the opponent's points allowed, both pulled toward the
 * league average, plus home advantage. It ignores injuries, weather, rest and
 * strength of schedule. Returns null when there are too few games.
 */
export function projectGame(
  league: LeagueId,
  homeLog: TeamGameLog[],
  awayLog: TeamGameLog[],
): GameProjection | null {
  const sampleSize = Math.min(homeLog.length, awayLog.length);
  if (sampleSize < MIN_GAMES) return null;
  const info = LEAGUES[league];
  const avg = info.avgScore;
  const teamVar = info.marginSd ** 2 / 2;
  const parts = [
    homeLog.map((g) => g.pointsFor),
    awayLog.map((g) => g.pointsAgainst),
    awayLog.map((g) => g.pointsFor),
    homeLog.map((g) => g.pointsAgainst),
  ].map((v) => shrunk(v, avg, teamVar));
  const [homeOff, awayDef, awayOff, homeDef] = parts;
  const homeScore = Math.max(0, homeOff.value + awayDef.value - avg + info.homeAdvantage / 2);
  const awayScore = Math.max(0, awayOff.value + homeDef.value - avg - info.homeAdvantage / 2);
  const se = Math.sqrt(parts.reduce((a, p) => a + p.varOfMean, 0));
  const margin = distribution(homeScore - awayScore, se, info.marginSd);
  const total = distribution(homeScore + awayScore, se, info.totalSd);
  return {
    homeScore,
    awayScore,
    margin,
    total,
    homeWin: estimate(margin, (mu, sd) => normalCdf(mu / sd)),
    sampleSize,
  };
}

function estimate(d: Distribution, f: (mu: number, sd: number) => number): ProbabilityEstimate {
  const a = f(d.mean - Z80 * d.se, d.sd);
  const b = f(d.mean + Z80 * d.se, d.sd);
  return { p: f(d.mean, Math.hypot(d.sd, d.se)), lo: Math.min(a, b), hi: Math.max(a, b) };
}

/** Chance a bet wins given that it doesn't push; comparable to no-vig prices. */
export const winShare = (s: OutcomeSplit) => s.over / (s.over + s.under);

export function homeCover(p: GameProjection, homeLine: number): ProbabilityEstimate {
  return estimate(p.margin, (mu, sd) => winShare(normalSplit(mu, sd, -homeLine)));
}

export function overTotal(p: GameProjection, line: number): ProbabilityEstimate {
  return estimate(p.total, (mu, sd) => winShare(normalSplit(mu, sd, line)));
}

export function projectDetail(d: GameDetail) {
  return projectGame(d.game.league, d.homeLog, d.awayLog);
}

export function flip(e: ProbabilityEstimate): ProbabilityEstimate {
  return { p: 1 - e.p, lo: 1 - e.hi, hi: 1 - e.lo };
}

export interface TeamForm {
  games: number;
  wins: number;
  losses: number;
  ties: number;
  scored: number;
  allowed: number;
  ats: { w: number; l: number; p: number };
  overs: { o: number; u: number; p: number };
}

export function teamForm(log: TeamGameLog[]): TeamForm {
  const f: TeamForm = {
    games: log.length, wins: 0, losses: 0, ties: 0,
    scored: mean(log.map((g) => g.pointsFor)),
    allowed: mean(log.map((g) => g.pointsAgainst)),
    ats: { w: 0, l: 0, p: 0 },
    overs: { o: 0, u: 0, p: 0 },
  };
  for (const g of log) {
    const diff = g.pointsFor - g.pointsAgainst;
    if (diff > 0) f.wins++;
    else if (diff < 0) f.losses++;
    else f.ties++;
    if (g.closingSpread !== undefined) {
      const c = diff + g.closingSpread;
      if (c > 0) f.ats.w++;
      else if (c < 0) f.ats.l++;
      else f.ats.p++;
    }
    if (g.closingTotal !== undefined) {
      const c = g.pointsFor + g.pointsAgainst - g.closingTotal;
      if (c > 0) f.overs.o++;
      else if (c < 0) f.overs.u++;
      else f.overs.p++;
    }
  }
  return f;
}
