import { Plus, Trash2 } from "lucide-react";
import { LEAGUE_LIST } from "@/lib/leagues";
import { BET_MARKETS, type BetLeg, type LeagueId } from "@/lib/types";

export const blankLeg = (league: LeagueId): BetLeg => ({ league, event: "", market: "Moneyline", selection: "", result: "pending" });

/** The picks inside a parlay. */
export function LegsEditor({ legs, onChange, invalid, results = true }: { legs: BetLeg[]; onChange: (legs: BetLeg[]) => void; invalid: boolean; /** Show each pick's result. */ results?: boolean }) {
  const set = (i: number, change: Partial<BetLeg>) => onChange(legs.map((l, j) => (i === j ? { ...l, ...change } : l)));
  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-1.5 text-sm text-muted">Picks</legend>
      {legs.map((leg, i) => (
        <div key={i} role="group" aria-label={`Pick ${i + 1}`} className="grid gap-2 rounded-lg border border-line p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Pick {i + 1}</span>
            {legs.length > 2 ? <button type="button" aria-label={`Remove pick ${i + 1}`} className="-my-2 -mr-2 flex size-11 cursor-pointer items-center justify-center text-muted hover:text-loss" onClick={() => onChange(legs.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button> : null}
          </div>
          <input aria-label={`Pick ${i + 1} selection`} className="field" placeholder="KC −3.5" maxLength={120} autoComplete="off" value={leg.selection} aria-invalid={invalid && !leg.selection.trim() ? true : undefined} onChange={(e) => set(i, { selection: e.target.value })} />
          <input aria-label={`Pick ${i + 1} game`} className="field" placeholder="Game, such as BUF @ KC" maxLength={120} autoComplete="off" value={leg.event} onChange={(e) => set(i, { event: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <select aria-label={`Pick ${i + 1} league`} className="field" value={leg.league} onChange={(e) => set(i, { league: e.target.value as LeagueId })}>{LEAGUE_LIST.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
            <select aria-label={`Pick ${i + 1} bet type`} className="field" value={leg.market} onChange={(e) => set(i, { market: e.target.value as BetLeg["market"] })}>{BET_MARKETS.filter((m) => m !== "Parlay").map((m) => <option key={m}>{m}</option>)}</select>
          </div>
          {results ? <select aria-label={`Pick ${i + 1} result`} className="field" value={leg.result} onChange={(e) => set(i, { result: e.target.value as BetLeg["result"] })}>
            <option value="pending">Open</option><option value="won">Won</option><option value="lost">Lost</option><option value="push">Push or void</option>
          </select> : null}
        </div>
      ))}
      {invalid && legs.some((l) => !l.selection.trim()) ? <p role="alert" className="text-xs text-loss">Fill in what each pick is.</p> : null}
      {legs.length < 30 ? <button type="button" className="btn" onClick={() => onChange([...legs, blankLeg(legs.at(-1)?.league ?? "nfl")])}><Plus className="size-4" aria-hidden="true" />Add a pick</button> : null}
    </fieldset>
  );
}
