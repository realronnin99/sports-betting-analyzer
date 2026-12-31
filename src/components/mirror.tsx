"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { useBets } from "@/lib/bet-store";
import { money } from "@/lib/format";
import { habitEffects, HABITS, MIN_MIRROR_BETS, mirrorBets, reflect, typicalStake, type Habit } from "@/lib/mirror";
import { Empty, Loading } from "./ui";

const tone = (x: number) => (x > 0 ? "text-gain" : x < 0 ? "text-loss" : "");
const upDown = (x: number) => (x === 0 ? "even" : `${x > 0 ? "up" : "down"} ${money(Math.abs(x))}`);

export function Mirror() {
  const all = useBets();
  const [picked, setPicked] = useState<ReadonlySet<Habit> | null>(null);
  const [flat, setFlat] = useState(false);
  if (!all) return <Loading />;
  const bets = mirrorBets(all);
  const bonuses = all.filter((b) => b.isBonus && b.result !== "pending").length;
  const missing = MIN_MIRROR_BETS - bets.length;
  if (missing > 0) return <Empty title="Not enough history yet">Settle {missing} more {missing === 1 ? "bet" : "bets"} and your mirror appears here. A few bets are nearly all luck.</Empty>;

  const effects = habitEffects(bets);
  // Opens on whatever cost the most, since that's the question worth asking.
  const without = picked ?? new Set(effects.filter((e) => e.profit < 0).slice(0, 1).map((e) => e.habit));
  const real = reflect(bets, new Set(), false);
  const mirror = reflect(bets, without, flat);
  const change = Math.round((mirror.profit - real.profit) * 100) / 100;
  const isChanged = without.size > 0 || flat;
  const flatChange = reflect(bets, new Set(), true).profit - real.profit;
  const toggle = (h: Habit) => {
    const next = new Set(without);
    if (!next.delete(h)) next.add(h);
    setPicked(next);
  };
  const option = (key: string, label: string, detail: React.ReactNode, on: boolean, onClick: () => void) => (
    <li key={key}>
      <button type="button" aria-pressed={on} onClick={onClick} className="flex min-h-16 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-raised">
        <span className={`flex size-6 shrink-0 items-center justify-center rounded-md border ${on ? "border-accent bg-accent text-page" : "border-muted"}`}>{on ? <Check className="size-4" aria-hidden="true" /> : null}</span>
        <span className="min-w-0 flex-1"><span className="block font-medium">{label}</span><span className="mt-0.5 block text-sm text-muted">{detail}</span></span>
      </button>
    </li>
  );

  return (
    <div className="mx-auto max-w-2xl">
      <section className="card p-5" aria-label="Comparison" aria-live="polite">
        <div className="grid grid-cols-2 gap-4">
          <div><p className="text-sm text-muted">What happened</p><p className={`mt-1 text-lg font-bold tracking-tight tabular-nums min-[360px]:text-2xl sm:text-4xl ${tone(real.profit)}`}>{money(real.profit, true)}</p><p className="mt-1 text-xs text-muted">{real.bets} bets</p></div>
          <div className="border-l border-line pl-4"><p className="text-sm text-muted">In the mirror</p><p className={`mt-1 text-lg font-bold tracking-tight tabular-nums min-[360px]:text-2xl sm:text-4xl ${tone(mirror.profit)}`}>{money(mirror.profit, true)}</p><p className="mt-1 text-xs text-muted">{mirror.bets} bets</p></div>
        </div>
        <p className="mt-4 border-t border-line pt-4 text-lg leading-snug font-semibold">
          {!isChanged ? "Choose something below to see what changes."
            : change === 0 ? "That wouldn't have changed anything."
            : <>You&apos;d be {upDown(mirror.profit)} instead of {upDown(real.profit)}. That&apos;s {money(Math.abs(change))} {change > 0 ? "better" : "worse"}.</>}
        </p>
        {bonuses ? <p className="mt-2 text-xs text-muted">Leaves out {bonuses} bonus {bonuses === 1 ? "bet" : "bets"}.</p> : null}
      </section>

      <h2 className="mt-8 mb-3 text-lg font-semibold">Take out</h2>
      <ul className="card divide-y divide-line overflow-hidden">
        {effects.map((e) => option(e.habit, HABITS[e.habit].label, <>{e.bets} bets{e.habit === "big" ? `, ${money(typicalStake(bets) * 2)} or more` : ""}, <span className={tone(e.profit)}>{money(e.profit, true)}</span></>, without.has(e.habit), () => toggle(e.habit)))}
        {option("flat", "Uneven bet sizes", <>Same money, split evenly: <span className={tone(flatChange)}>{money(flatChange, true)}</span></>, flat, () => { setPicked(without); setFlat(!flat); })}
      </ul>
      <p className="mt-4 text-sm leading-relaxed text-muted">Hindsight always finds something, and with {bets.length} settled bets luck plays a big part. Look for a habit that keeps costing you month after month. No mix of bets is sure to win.</p>
    </div>
  );
}
