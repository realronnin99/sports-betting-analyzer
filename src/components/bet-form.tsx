"use client";

import { ClipboardPaste, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BetDraft } from "@/lib/bet-link";
import { money, pct } from "@/lib/format";
import { LEAGUE_LIST } from "@/lib/leagues";
import { formatAmerican, impliedProbability, isValidAmerican, profitOnWin } from "@/lib/odds";
import { parseSlip } from "@/lib/slip";
import { BET_MARKETS, type Bet, type BetMarket, type BetResult, type LeagueId } from "@/lib/types";

/** Accepts "+120", "120", "-110" and the typographic minus. */
export function parseOdds(text: string): number | null {
  const t = text.trim().replace("−", "-");
  if (!/^[+-]?\d{3,6}$/.test(t)) return null;
  const n = Number(t);
  return isValidAmerican(n) ? n : null;
}

const ODDS_HELP = "Enter American odds such as -110 or +120.";

export function BetForm({ initial, paste = false, onSave, onClose }: {
  initial: Bet | BetDraft | null;
  /** Start with the bet slip box open. */
  paste?: boolean;
  /** Returns an error message, or null when saved. */
  onSave: (bet: Bet) => string | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const existing = initial && "id" in initial ? initial : null;
  const [f, setF] = useState({
    league: (initial?.league ?? "nfl") as LeagueId,
    market: (initial?.market ?? "Moneyline") as BetMarket,
    event: initial?.event ?? "",
    selection: initial?.selection ?? "",
    book: initial?.book ?? "",
    odds: initial ? String(initial.odds) : "",
    stake: existing ? String(existing.stake) : "",
    result: (existing?.result ?? "pending") as BetResult,
    closing: existing?.closingOdds !== undefined ? String(existing.closingOdds) : "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pasting, setPasting] = useState(paste);
  const [slip, setSlip] = useState("");
  const [review, setReview] = useState<{ found: boolean; lines: string[] } | null>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [key]: e.target.value });
  const odds = parseOdds(f.odds);
  const stake = /^\d+(\.\d{1,2})?$/.test(f.stake.trim()) ? Number(f.stake) : NaN;

  const readSlip = () => {
    const r = parseSlip(slip);
    // Any words can pass for a selection, so ask for one more recognizable detail.
    const found = r.missing.length < 5;
    // Clears what wasn't found, so nothing from an earlier paste is left behind.
    if (found) {
      setF({
        ...f, league: r.league ?? f.league, market: r.market ?? f.market, event: r.event ?? "", selection: r.selection ?? "", book: r.book ?? "",
        odds: r.odds === undefined ? "" : formatAmerican(r.odds), stake: r.stake === undefined ? "" : String(r.stake), result: r.result ?? "pending", closing: "",
      });
      setErrors({});
      setPasting(false);
    }
    setReview({ found, lines: [...(r.missing.length ? [`Not found: ${r.missing.join(", ")}.`] : []), ...r.notes] });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const closing = f.closing.trim() ? parseOdds(f.closing) : undefined;
    const next: Record<string, string> = {};
    if (!f.event.trim()) next.event = "Enter the game, such as BUF @ KC.";
    if (!f.selection.trim()) next.selection = "Enter what you bet on.";
    if (odds === null) next.odds = ODDS_HELP;
    if (!(stake > 0)) next.stake = "Enter an amount above 0, such as 25.";
    if (closing === null) next.closing = ODDS_HELP;
    setErrors(next);
    if (Object.keys(next).length || odds === null) {
      dialog.current?.querySelector<HTMLElement>(`[name="${Object.keys(next)[0]}"]`)?.focus();
      return;
    }
    const now = new Date().toISOString();
    const problem = onSave({
      id: existing?.id ?? crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      league: f.league, market: f.market, event: f.event.trim(), selection: f.selection.trim(), book: f.book.trim(),
      odds, stake, result: f.result,
      placedAt: existing?.placedAt ?? now,
      settledAt: f.result === "pending" ? undefined : existing?.settledAt ?? now,
      closingOdds: closing ?? undefined,
      fromSampleData: initial?.fromSampleData,
    });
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
            <div className="grid gap-3 rounded-lg border border-line p-3">
              <label className="grid gap-1.5 text-sm">
                <span className="text-muted">Bet slip text</span>
                <textarea className="field h-32 resize-y py-2" value={slip} maxLength={5000} onChange={(e) => setSlip(e.target.value)} placeholder="Paste here" />
              </label>
              <p className="text-sm text-muted">Screenshot your bet, open it in Photos, hold down on the text, then Select All and Copy. The text stays on this device.</p>
              <button type="button" className="btn btn-primary" disabled={!slip.trim()} onClick={readSlip}>Fill in the form</button>
            </div>
          ) : <button type="button" className="btn" onClick={() => setPasting(true)}><ClipboardPaste className="size-4" aria-hidden="true" />Paste my bet</button>
        ) : null}
        <div role="status" className="empty:hidden">
          {review ? (
            <div className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
              <p>{review.found ? "Check every field before saving." : "Couldn't read a bet in that text. You can fill in the form yourself."}</p>
              {review.found ? review.lines.map((l) => <p key={l} className="mt-1">{l}</p>) : null}
            </div>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1.5 text-sm"><span className="text-muted">League</span>
            <select className="field" value={f.league} onChange={set("league")}>{LEAGUE_LIST.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
          <label className="grid gap-1.5 text-sm"><span className="text-muted">Bet type</span>
            <select className="field" value={f.market} onChange={set("market")}>{BET_MARKETS.map((m) => <option key={m}>{m}</option>)}</select></label>
        </div>
        {input("event", "Game", { placeholder: "BUF @ KC" })}
        {input("selection", "Selection", { placeholder: "KC −3.5" })}
        <div className="grid grid-cols-2 gap-3">
          {/* The iPhone number pad has no minus key, so odds use the full keyboard. */}
          {input("odds", "Odds", { placeholder: "-110" })}
          {input("stake", "Stake ($)", { placeholder: "25", inputMode: "decimal" })}
        </div>
        <p className="min-h-5 text-sm text-muted" aria-live="polite">
          {odds !== null ? <>Breaks even at {pct(impliedProbability(odds), 1)}.{stake > 0 ? ` Wins ${money(profitOnWin(odds, stake))} profit.` : ""}</> : null}
        </p>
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
