import { summarize } from "@/lib/bets";
import { money, pct, signed } from "@/lib/format";
import type { Bet } from "@/lib/types";
import { Stat } from "./ui";

export function BetStats({ bets }: { bets: Bet[] }) {
  const s = summarize(bets);
  const tone = (x: number | null) => (x === null || x === 0 ? undefined : x > 0 ? ("gain" as const) : ("loss" as const));
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Profit" value={money(s.profit, true)} tone={tone(s.profit)} detail={`${money(s.staked)} settled`} />
      <Stat label="Return on stakes" value={s.roi === null ? "–" : signed(s.roi * 100, 1, "%")} tone={tone(s.roi)} detail={s.clv === null ? "Add closing odds to see line value" : `${signed(s.clv * 100, 1, " pts")} vs closing odds`} />
      <Stat label="Win rate" value={s.winRate === null ? "–" : pct(s.winRate, 1)} detail={s.breakEven === null ? "No settled bets yet" : `80% range ${pct(s.winRateRange.lo)}–${pct(s.winRateRange.hi)}; ${pct(s.breakEven, 1)} breaks even`} />
      <Stat label="Record" value={`${s.won}-${s.lost}${s.push ? `-${s.push}` : ""}`} detail={`${s.pending} open, ${money(s.openStake)} at stake`} />
    </div>
  );
}
