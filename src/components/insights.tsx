import { findInsights, MIN_SETTLED, settledCount, type Insight } from "@/lib/insights";
import { money } from "@/lib/format";
import type { Bet } from "@/lib/types";
import { Section } from "./ui";

function List({ title, items, none }: { title: string; items: Insight[]; none: string }) {
  return (
    <div className="card p-4">
      <h3 className="text-sm font-medium">{title}</h3>
      {items.length ? (
        <ul className="mt-1 divide-y divide-line">
          {items.map((i) => (
            <li key={`${i.kind}-${i.label}`} className="flex items-start justify-between gap-4 py-3 last:pb-0">
              <div className="min-w-0">
                <p className="font-medium break-words">{i.label}</p>
                <p className="mt-0.5 text-xs text-muted">{i.kind} · {i.settled} bets · {i.notable ? "Probably more than luck" : "Could easily be luck"}</p>
              </div>
              <p className={`shrink-0 font-semibold tabular-nums ${i.profit > 0 ? "text-accent" : "text-loss"}`}>{money(i.profit, true)}</p>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-muted">{none}</p>}
    </div>
  );
}

/** Where the money went, in plain words. */
export function Insights({ bets }: { bets: Bet[] }) {
  const { losing, winning } = findInsights(bets);
  const settled = settledCount(bets);
  if (!settled) return null;
  const needed = 10 - settled;
  return (
    <Section title="Where you're winning and losing" note={losing.length || winning.length ? "The same bet can count in more than one group. Past results don't predict the next bet." : undefined}>
      {losing.length || winning.length ? (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <List title="Costing you the most" items={losing} none="No group is losing money so far." />
          <List title="Making you the most" items={winning} none="No group is ahead so far." />
        </div>
      ) : (
        <p className="card p-4 text-sm text-muted">
          {needed > 0 ? `Settle about ${needed} more ${needed === 1 ? "bet" : "bets"} to start seeing patterns.` : `Patterns appear once two different kinds of bets have at least ${MIN_SETTLED} settled each.`}
        </p>
      )}
    </Section>
  );
}
