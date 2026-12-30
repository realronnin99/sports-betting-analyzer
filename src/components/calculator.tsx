"use client";

import { useState } from "react";
import { money, pct, signed } from "@/lib/format";
import { americanToDecimal, expectedValue, impliedProbability, profitOnWin, removeVig } from "@/lib/odds";
import { parseMoney, parseOdds } from "@/lib/typed";
import { Stat } from "./ui";

export function OddsCalculator() {
  const [a, setA] = useState("-110");
  const [b, setB] = useState("-110");
  const [stake, setStake] = useState("100");
  const [chance, setChance] = useState("50");
  const oddsA = parseOdds(a);
  const oddsB = parseOdds(b);
  const s = parseMoney(stake) ?? NaN;
  const p = chance.trim() ? Number(chance) / 100 : NaN;
  const validStake = s > 0 && Number.isFinite(s);
  const validChance = p >= 0 && p <= 1;
  const fair = oddsA !== null && oddsB !== null ? removeVig(oddsA, oddsB) : null;
  const ev = oddsA !== null && validStake && validChance ? expectedValue(p, oddsA) * s : null;

  const field = (label: string, value: string, set: (v: string) => void, error: string | null, numeric = false) => (
    <label className="grid content-start gap-1.5 text-sm">
      <span className="text-muted">{label}</span>
      <input className="field" value={value} onChange={(e) => set(e.target.value)} inputMode={numeric ? "decimal" : undefined} autoComplete="off" aria-invalid={error ? true : undefined} />
      {error ? <span className="text-xs text-loss">{error}</span> : null}
    </label>
  );
  const oddsError = "Use American odds, such as -110 or +120.";

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
      <div className="card grid content-start gap-4 p-5">
        {field("Your side's odds", a, setA, oddsA === null ? oddsError : null)}
        {field("Other side's odds", b, setB, oddsB === null ? oddsError : null)}
        {field("Stake ($)", stake, setStake, validStake ? null : "Enter an amount above 0.", true)}
        {field("Your estimated win chance (%)", chance, setChance, validChance ? null : "Enter 0 to 100.", true)}
      </div>
      <div className="grid content-start gap-3 sm:grid-cols-2" aria-live="polite">
        <Stat label="Implied probability" value={oddsA !== null ? pct(impliedProbability(oddsA), 1) : "–"} detail="Win rate needed to break even at your odds" />
        <Stat label="Fair probability" value={fair ? pct(fair.a, 1) : "–"} detail="Implied probability with the book's margin removed" />
        <Stat label="Book's margin" value={fair ? pct(fair.margin, 1) : "–"} detail="How far the two sides add up past 100%" />
        <Stat label="Profit if it wins" value={oddsA !== null && validStake ? money(profitOnWin(oddsA, s)) : "–"} detail={oddsA !== null ? `Decimal odds ${americanToDecimal(oddsA).toFixed(2)}` : undefined} />
        <div className="sm:col-span-2">
          <Stat label="Average result if your estimate is right" value={ev !== null ? money(ev, true) : "–"} tone={ev === null || Math.abs(ev) < 0.005 ? undefined : ev > 0 ? "gain" : "loss"}
            detail={ev !== null ? `${signed((ev / s) * 100, 1, "%")} of your stake per bet, over many bets. One bet can only win or lose, and estimates are often wrong.` : undefined} />
        </div>
      </div>
    </div>
  );
}
