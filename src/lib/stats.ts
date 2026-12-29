/** Small, dependency-free statistics helpers. */

/** Two-sided 80% normal quantile: every "80% range" in the app uses this. */
export const Z80 = 1.2816;

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
}

/** Sample variance (n - 1). */
export function variance(xs: number[]): number {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1);
}

/** Standard normal CDF (Abramowitz & Stegun 26.2.17, |error| < 7.5e-8). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - tail : tail;
}

export interface OutcomeSplit {
  over: number;
  push: number;
  under: number;
}

/**
 * Splits a normal outcome around a line. Real scores are whole numbers, so a
 * whole-number line gets the probability mass within half a point as a push.
 */
export function normalSplit(mu: number, sd: number, line: number): OutcomeSplit {
  const half = Number.isInteger(line) ? 0.5 : 0;
  const under = normalCdf((line - half - mu) / sd);
  const over = 1 - normalCdf((line + half - mu) / sd);
  return { over, under, push: Math.max(0, 1 - over - under) };
}

/**
 * Probability mass for a count with the given mean and variance: negative
 * binomial when over-dispersed, Poisson otherwise.
 */
export function countPmf(mu: number, varc: number, max: number): number[] {
  const m = Math.max(mu, 1e-6);
  const out: number[] = [];
  if (varc <= m * 1.01) {
    let p = Math.exp(-m);
    for (let k = 0; k <= max; k++) {
      out.push(p);
      p *= m / (k + 1);
    }
    return out;
  }
  const r = (m * m) / (varc - m);
  const q = m / (r + m);
  let p = Math.exp(r * Math.log(1 - q));
  for (let k = 0; k <= max; k++) {
    out.push(p);
    p *= ((k + r) / (k + 1)) * q;
  }
  return out;
}

export function countSplit(mu: number, varc: number, line: number): OutcomeSplit {
  const pmf = countPmf(mu, varc, Math.floor(line));
  let under = 0;
  let push = 0;
  pmf.forEach((p, k) => {
    if (k < line) under += p;
    else push += p;
  });
  return { under, push, over: Math.max(0, 1 - under - push) };
}

/** Smallest k with P(X <= k) >= q. */
export function countQuantile(mu: number, varc: number, q: number): number {
  const pmf = countPmf(mu, varc, Math.ceil(mu + 12 * Math.sqrt(varc) + 20));
  let c = 0;
  for (let k = 0; k < pmf.length; k++) {
    c += pmf[k];
    if (c >= q) return k;
  }
  return pmf.length - 1;
}

/** Wilson score interval: a sane range for a hit rate even with few games. */
export function wilson(successes: number, n: number, z = Z80): { lo: number; hi: number } {
  if (n === 0) return { lo: 0, hi: 1 };
  const p = successes / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { lo: Math.max(0, (c - w) / d), hi: Math.min(1, (c + w) / d) };
}
