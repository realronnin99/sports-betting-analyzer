import { countQuantile, countSplit, mean, normalSplit, variance, wilson, Z80 } from "../stats";
import type { PlayerGameLog, PropMarket, StatKind } from "../types";
import { MIN_GAMES, winShare, type ProbabilityEstimate, type Range } from "./game";

/** A game this many games ago counts half as much as the latest one. */
const HALF_LIFE = 8;

export interface PropProjection {
  mean: number;
  se: number;
  variance: number;
  /** 80% range for a single game. */
  range: Range;
  sampleSize: number;
  over: (line: number) => ProbabilityEstimate;
}

/** Recency-weighted average with the spread taken from the player's own games. */
export function projectProp(kind: StatKind, log: PlayerGameLog[]): PropProjection | null {
  if (log.length < MIN_GAMES) return null;
  const values = log.map((g) => g.value);
  const raw = values.map((_, i) => 0.5 ** (i / HALF_LIFE));
  const sum = raw.reduce((a, b) => a + b, 0);
  const weights = raw.map((w) => w / sum);
  const mu = values.reduce((a, v, i) => a + v * weights[i], 0);
  // Counts vary at least as much as a Poisson; yardage gets a floor of 20% of the mean.
  const floor = kind === "count" ? Math.max(mu, 0.05) : Math.max((0.2 * mu) ** 2, 1);
  const v = Math.max(variance(values), floor);
  const se = Math.sqrt(v * weights.reduce((a, w) => a + w * w, 0));
  const predictive = v + se * se;

  const at = (m: number, varc: number, line: number) => {
    const safe = Math.max(m, 0.01);
    return winShare(
      kind === "count" ? countSplit(safe, varc, line) : normalSplit(safe, Math.sqrt(varc), line),
    );
  };
  const spread = Z80 * Math.sqrt(predictive);
  return {
    mean: mu,
    se,
    variance: v,
    sampleSize: values.length,
    range:
      kind === "count"
        ? { lo: countQuantile(mu, predictive, 0.1), hi: countQuantile(mu, predictive, 0.9) }
        : { lo: Math.max(0, mu - spread), hi: mu + spread },
    over: (line) => ({
      p: at(mu, predictive, line),
      lo: at(mu - Z80 * se, v, line),
      hi: at(mu + Z80 * se, v, line),
    }),
  };
}

export interface HitRate extends Range {
  label: string;
  overs: number;
  pushes: number;
  games: number;
  /** null when no game had a decision. */
  rate: number | null;
  average: number;
}

export function hitRate(label: string, log: PlayerGameLog[], line: number): HitRate {
  const overs = log.filter((g) => g.value > line).length;
  const pushes = log.filter((g) => g.value === line).length;
  const decided = log.length - pushes;
  return {
    label, overs, pushes, games: log.length,
    rate: decided ? overs / decided : null,
    average: mean(log.map((g) => g.value)),
    ...wilson(overs, decided),
  };
}

export function hitRates(prop: PropMarket, line: number): HitRate[] {
  const { log } = prop;
  return [
    hitRate("Last 5", log.slice(0, 5), line),
    hitRate("Last 10", log.slice(0, 10), line),
    hitRate(`All ${log.length}`, log, line),
    hitRate("Home", log.filter((g) => g.isHome), line),
    hitRate("Away", log.filter((g) => !g.isHome), line),
  ].filter((h) => h.games > 0);
}
