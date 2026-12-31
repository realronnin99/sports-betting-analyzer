"use client";

import { Camera, Layers, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BetDraft } from "@/lib/bet-link";
import { money, pct } from "@/lib/format";
import { LEAGUE_LIST } from "@/lib/leagues";
import { formatAmerican, impliedProbability, profitOnWin } from "@/lib/odds";
import { absorbDoubleTap } from "@/lib/absorb-tap";
import { isRepeat } from "@/lib/bets";
import { useBets, useLimit } from "@/lib/bet-store";
import { shiftLine } from "@/lib/lines";
import { limitLevel, staked } from "@/lib/limits";
import { parlayResult } from "@/lib/results";
import type { SlipResult } from "@/lib/slip";
import { parseMoney, parseOdds } from "@/lib/typed";
import { BET_MARKETS, type Bet, type BetLeg, type BetMarket, type BetResult, type LeagueId } from "@/lib/types";
import { blankLeg, LegsEditor } from "./legs-editor";
import { isSlip, SlipReader, SlipReview } from "./slip-reader";

const ODDS_HELP = "Enter American odds such as -110 or +120.";

export function BetForm({ initial, paste = false, onSave, onClose, onParlay }: {
  /** `odds` may be missing when only the sportsbook knows them. */
  initial: Bet | (Omit<BetDraft, "odds"> & { odds?: number; stake?: number; legs?: BetLeg[] }) | null;
  /** Start with the bet slip box open. */
  paste?: boolean;
  /** Returns an error message, or null when saved. */
  onSave: (bet: Bet) => string | null;
  onClose: () => void;
  /** Offered for a tapped price: starts a parlay with it. */
  onParlay?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const existing = initial && "id" in initial ? initial : null;
  const [f, setF] = useState({
    league: (initial?.league ?? "nfl") as LeagueId,
    market: (initial?.market ?? "Moneyline") as BetMarket,
    event: initial?.event ?? "",
    selection: initial?.selection ?? "",
    book: initial?.book ?? "",
    odds: initial?.odds === undefined ? "" : String(initial.odds),
    stake: initial?.stake ? String(initial.stake) : "",
    result: (existing?.result ?? "pending") as BetResult,
    closing: existing?.closingOdds !== undefined ? String(existing.closingOdds) : "",
  });
  const [isBonus, setIsBonus] = useState(Boolean(existing?.isBonus));
  const [legs, setLegs] = useState<BetLeg[]>(initial?.legs ?? []);
  const bets = useBets();
  const limit = useLimit();
  const [errors, setErrors] = useState<Record<string, string>>({});
  /** They were told this bet is already saved. */
  const [warned, setWarned] = useState(false);
  /** The line was moved here, so the odds may belong to the old one. */
  const [moved, setMoved] = useState(false);
  const [pasting, setPasting] = useState(paste);
  const [review, setReview] = useState<SlipResult | null>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  // Parlays saved without separate picks keep their plain game and selection.
  const hasLegs = f.market === "Parlay" && legs.length > 0;
  const setMarket = (market: BetMarket) => {
    setF({ ...f, market });
    if (market === "Parlay" && !legs.length && !f.selection.trim()) setLegs([blankLeg(f.league), blankLeg(f.league)]);
  };
  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [key]: e.target.value });
  const odds = parseOdds(f.odds);
  const stake = parseMoney(f.stake) ?? NaN;

  const readSlip = (r: SlipResult) => {
    // Clears what wasn't found, so nothing from an earlier paste is left behind.
    if (isSlip(r)) {
      setF({
        ...f, league: r.league ?? f.league, market: r.market ?? f.market, event: r.event ?? "", selection: r.selection ?? "", book: r.book ?? "",
        odds: r.odds === undefined ? "" : formatAmerican(r.odds), stake: r.stake === undefined ? "" : String(r.stake), result: r.result ?? "pending", closing: "",
      });
      setLegs(r.legs ?? []);
      setIsBonus(false);
      setMoved(false);
      setErrors({});
      setWarned(false);
      setPasting(false);
    }
    setReview(r);
  };

  // Only new bets, since an old one being edited has already been placed.
  const used = !existing && !isBonus && bets && limit && limit.amount > 0 && stake > 0 ? staked(bets, limit.period, new Date()) + stake : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const closing = f.closing.trim() ? parseOdds(f.closing) : undefined;
    const next: Record<string, string> = {};
    if (hasLegs) { if (legs.some((l) => !l.selection.trim())) next.legs = "Fill in what each pick is."; }
    else if (!f.event.trim()) next.event = "Enter the game, such as BUF @ KC.";
    if (!hasLegs && !f.selection.trim()) next.selection = "Enter what you bet on.";
    if (odds === null) next.odds = ODDS_HELP;
    if (!(stake > 0)) next.stake = "Enter an amount above 0, such as 25.";
    if (closing === null) next.closing = ODDS_HELP;
    setErrors(next);
    if (Object.keys(next).length || odds === null) {
      dialog.current?.querySelector<HTMLElement>(`[name="${Object.keys(next)[0]}"]`)?.focus();
      return;
    }
    const now = new Date().toISOString();
    // A start time or closing price found for a different game or selection no longer applies.
    const sameGame = initial?.league === f.league && initial.event === f.event.trim();
    const sameBet = sameGame && existing?.market === f.market && existing.selection === f.selection.trim();
    const byApp = existing?.closingBy === "app" && closing === existing.closingOdds;
    const picks = legs.map((l) => ({ ...l, selection: l.selection.trim(), event: l.event.trim() }));
    const games = [...new Set(picks.map((l) => l.event).filter(Boolean))];
    // A decided set of picks decides the parlay, unless the person chose a result.
    const result = hasLegs && f.result === "pending" ? parlayResult(picks) : f.result;
    const bet: Bet = {
      id: existing?.id ?? crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      league: f.league, market: f.market, event: hasLegs ? (games.length === 1 ? games[0] : games.length ? `${games.length} games` : "Several games") : f.event.trim(),
      selection: hasLegs ? `${picks.length}-leg parlay` : f.selection.trim(), legs: hasLegs ? picks : undefined, book: f.book.trim(),
      odds, stake, result,
      placedAt: existing?.placedAt ?? now,
      settledAt: result === "pending" ? undefined : existing?.settledAt ?? now,
      startsAt: sameGame ? initial?.startsAt : undefined,
      settledBy: existing && existing.result === result ? existing.settledBy : existing || result !== "pending" ? "you" : undefined,
      closingOdds: byApp && !sameBet ? undefined : closing ?? undefined,
      closingBy: byApp && sameBet ? "app" : undefined,
      fromSampleData: initial?.fromSampleData,
      ...(isBonus ? { isBonus } : {}),
    };
    const repeats = existing || warned ? [] : bets?.filter((b) => isRepeat(bet, b)) ?? [];
    if (repeats.length) {
      setWarned(true);
      const settled = repeats.every((b) => b.result !== "pending");
      return setErrors({ form: `${settled ? `This exact bet is already in your history as ${{ won: "won", lost: "lost", push: "a push", pending: "" }[repeats[0].result]}.` : "You already have this exact bet open."} If you placed it twice, choose Add bet again.` });
    }
    const problem = onSave(bet);
    if (!problem) absorbDoubleTap();
    if (problem) setErrors({ form: problem });
  };

  const input = (key: "event" | "selection" | "book" | "odds" | "stake" | "closing", label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="grid content-start gap-1.5 text-sm">
      <span className="text-muted">{label}</span>
      <input name={key} className="field" value={f[key]} onChange={set(key)} maxLength={120} autoComplete="off"
        aria-invalid={errors[key] ? true : undefined} aria-describedby={errors[key] ? `err-${key}` : undefined} {...props} />
      {errors[key] ? <span id={`err-${key}`} className="text-xs text-loss">{errors[key]}</span> : null}
    </label>
  );

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="bet-form-title"
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-xl border border-line bg-card p-0 text-ink">
      <form onSubmit={submit} noValidate className="grid gap-4 p-5">
        <div className="flex items-center justify-between">
          <h2 id="bet-form-title" className="text-lg font-semibold">{existing ? "Edit bet" : "Add a bet"}</h2>
          <button type="button" aria-label="Close" className="flex size-11 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => dialog.current?.close()}><X className="size-5" /></button>
        </div>
        {initial?.fromSampleData ? <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">This price is simulated. The bet will be marked as sample.</p> : null}
        {!initial ? (
          pasting ? (
            <SlipReader onRead={readSlip} />
          ) : <button type="button" className="btn" onClick={() => setPasting(true)}><Camera className="size-4" aria-hidden="true" />Scan a bet slip</button>
        ) : null}
        <SlipReview result={review} />
        {onParlay ? <button type="button" className="btn" onClick={onParlay}><Layers className="size-4" aria-hidden="true" />Use it in a parlay</button> : null}
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1.5 text-sm"><span className="text-muted">League</span>
            <select className="field" value={f.league} onChange={set("league")}>{LEAGUE_LIST.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
          <label className="grid gap-1.5 text-sm"><span className="text-muted">Bet type</span>
            <select className="field" value={f.market} onChange={(e) => setMarket(e.target.value as BetMarket)}>{BET_MARKETS.map((m) => <option key={m}>{m}</option>)}</select></label>
        </div>
        {hasLegs ? <LegsEditor legs={legs} onChange={setLegs} invalid={Boolean(errors.legs)} /> : (
          <>
            {input("event", "Game", { placeholder: "BUF @ KC" })}
            {input("selection", "Selection", { placeholder: "KC −3.5" })}
            {(f.market === "Player prop" || f.market === "Total") && (shiftLine(f.selection, 1) || shiftLine(f.selection, -1)) ? (
              <div>
                <div role="group" aria-label="Move the line" className="grid grid-cols-2 gap-3">
                  {([[-1, "Lower line", Minus], [1, "Higher line", Plus]] as const).map(([by, label, Icon]) => {
                    const next = shiftLine(f.selection, by);
                    return <button key={by} type="button" className="btn" disabled={!next} onClick={() => { if (next) { setF({ ...f, selection: next }); setMoved(true); } }}><Icon className="size-4" aria-hidden="true" />{label}</button>;
                  })}
                </div>
                <p role="status" className="text-xs text-muted">{moved ? <span className="mt-2 block">Now {f.selection}. Each line pays differently, so make sure the odds match your slip.</span> : null}</p>
              </div>
            ) : null}
            {f.market === "Parlay" ? <button type="button" className="btn" onClick={() => setLegs([blankLeg(f.league), blankLeg(f.league)])}>List each pick</button> : null}
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          {/* The iPhone number pad has no minus key, so odds use the full keyboard. */}
          {input("odds", "Odds", { placeholder: "-110" })}
          {input("stake", "Stake ($)", { placeholder: "25", inputMode: "decimal" })}
        </div>
        <label className="-my-1 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={isBonus} onChange={(e) => setIsBonus(e.target.checked)} />
          <span>Bonus bet<span className="text-muted">{isBonus ? ". Counts as $0 if it loses." : " (optional)"}</span></span>
        </label>
        <p className="min-h-5 text-sm text-muted" aria-live="polite">
          {odds !== null ? <>{isBonus ? "" : `Breaks even at ${pct(impliedProbability(odds), 1)}.`}{stake > 0 ? ` Wins ${money(profitOnWin(odds, stake))} profit.` : ""}</> : null}
        </p>
        {used !== null && limit && limitLevel(used, limit.amount) !== "ok" ? (
          <p role="status" className={`rounded-lg px-3 py-2 text-sm ${used > limit.amount ? "bg-raised text-loss" : "bg-warn-soft text-warn"}`}>
            This brings {limit.period === "week" ? "the week" : "the month"} to {money(used)} of your {money(limit.amount)} limit{used > limit.amount ? `, ${money(used - limit.amount)} over` : ""}.
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          {input("book", "Sportsbook (optional)")}
          {input("closing", "Closing odds (optional)", { placeholder: "-115" })}
        </div>
        <label className="grid gap-1.5 text-sm"><span className="text-muted">Result</span>
          <select className="field" value={f.result} onChange={set("result")}>
            <option value="pending">Open</option><option value="won">Won</option><option value="lost">Lost</option><option value="push">Push or void</option>
          </select></label>
        {errors.form ? <p role="alert" className="text-sm text-loss">{errors.form}</p> : null}
        <button type="submit" className="btn btn-primary w-full">{existing ? "Save changes" : "Add bet"}</button>
      </form>
    </dialog>
  );
}
