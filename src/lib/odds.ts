/** Odds conversions. American odds are integers <= -100 or >= +100. */

export function isValidAmerican(odds: number): boolean {
  return Number.isFinite(odds) && Math.abs(odds) >= 100;
}

function assertAmerican(odds: number) {
  if (!isValidAmerican(odds)) throw new RangeError(`Invalid American odds: ${odds}`);
}

export function americanToDecimal(odds: number): number {
  assertAmerican(odds);
  return odds > 0 ? 1 + odds / 100 : 1 + 100 / -odds;
}

export function decimalToAmerican(decimal: number): number {
  if (!(decimal > 1)) throw new RangeError(`Invalid decimal odds: ${decimal}`);
  return decimal >= 2 ? Math.round((decimal - 1) * 100) : Math.round(-100 / (decimal - 1));
}

/** Break-even probability, including the bookmaker's margin. */
export function impliedProbability(odds: number): number {
  return 1 / americanToDecimal(odds);
}

/** Proportionally removes the margin from a two-way market. */
export function removeVig(a: number, b: number): { a: number; b: number; margin: number } {
  const pa = impliedProbability(a);
  const pb = impliedProbability(b);
  return { a: pa / (pa + pb), b: pb / (pa + pb), margin: pa + pb - 1 };
}

/** Net profit on a win, excluding the returned stake. */
export function profitOnWin(odds: number, stake: number): number {
  return stake * (americanToDecimal(odds) - 1);
}

/** Expected profit per 1 unit staked. A push returns the stake. */
export function expectedValue(pWin: number, odds: number, pPush = 0): number {
  return pWin * (americanToDecimal(odds) - 1) - (1 - pWin - pPush);
}

export function formatAmerican(odds: number): string {
  return odds > 0 ? `+${odds}` : `−${Math.abs(odds)}`;
}

export function formatLine(line: number): string {
  if (line === 0) return "PK";
  return line > 0 ? `+${line}` : `−${Math.abs(line)}`;
}
