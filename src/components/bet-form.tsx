"use client";

import { Camera, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BetDraft } from "@/lib/bet-link";
import { money, pct } from "@/lib/format";
import { LEAGUE_LIST } from "@/lib/leagues";
import { formatAmerican, impliedProbability, isValidAmerican, profitOnWin } from "@/lib/odds";
import { useBets, useLimit } from "@/lib/bet-store";
import { limitLevel, staked } from "@/lib/limits";
import { parlayResult } from "@/lib/results";
import { parseSlip } from "@/lib/slip";
import { BET_MARKETS, type Bet, type BetLeg, type BetMarket, type BetResult, type LeagueId } from "@/lib/types";
import { blankLeg, LegsEditor } from "./legs-editor";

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
  const [legs, setLegs] = useState<BetLeg[]>(existing?.legs ?? []);
  const bets = useBets();
  const limit = useLimit();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pasting, setPasting] = useState(paste);
  const [slip, setSlip] = useState("");
  const [reading, setReading] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState("");
  const photo = useRef<HTMLInputElement>(null);
  const [review, setReview] = useState<{ found: boolean; lines: string[] } | null>(null);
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
  const stake = /^\d+(\.\d{1,2})?$/.test(f.stake.trim()) ? Number(f.stake) : NaN;

  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoError("");
    setReview(null);
    setReading(0);
    try {
      const { readPhoto } = await import("@/lib/read-photo");
      const { text, sparse } = await readPhoto(file, setReading);
      setSlip(text.slice(0, 5000));
      readSlip(text, sparse);
    } catch (cause) {
      console.warn("Photo not read", cause);
      setPhotoError("Couldn't read that photo. Try a screenshot instead, or paste the text below.");
    } finally {
      setReading(null);
    }
  };

  const readSlip = (text: string, sparse = "") => {
    const r = parseSlip(text, sparse);
    // Any words can pass for a selection, so ask for one more recognizable detail.
    const found = r.missing.length < 5;
    // Clears what wasn't found, so nothing from an earlier paste is left behind.
    if (found) {
      setF({
        ...f, league: r.league ?? f.league, market: r.market ?? f.market, event: r.event ?? "", selection: r.selection ?? "", book: r.book ?? "",
        odds: r.odds === undefined ? "" : formatAmerican(r.odds), stake: r.stake === undefined ? "" : String(r.stake), result: r.result ?? "pending", closing: "",
      });
      setLegs(r.legs ?? []);
      setErrors({});
      setPasting(false);
    }
    setReview({ found, lines: [...(r.missing.length ? [`Not found: ${r.missing.join(", ")}.`] : []), ...r.notes] });
  };

  // Only new bets, since an old one being edited has already been placed.
  const used = !existing && bets && limit && limit.amount > 0 && stake > 0 ? staked(bets, limit.period, new Date()) + stake : null;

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
    const problem = onSave({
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
              <button type="button" className="btn btn-primary" disabled={reading !== null} onClick={() => photo.current?.click()}>
                <Camera className="size-4" aria-hidden="true" />{reading === null ? "Choose a photo" : `Reading ${Math.round(reading * 100)}%`}
              </button>
              <input ref={photo} type="file" accept="image/*" className="hidden" aria-label="Photo of a bet slip" onChange={pickPhoto} />
              <p className="text-sm text-muted">A screenshot of one bet works best. It&apos;s read on this device and never uploaded.</p>
              {photoError ? <p role="alert" className="text-sm text-loss">{photoError}</p> : null}
              <label className="grid gap-1.5 text-sm">
                <span className="text-muted">Or paste the slip&apos;s text</span>
                <textarea className="field h-32 resize-y py-2" value={slip} maxLength={5000} onChange={(e) => setSlip(e.target.value)} placeholder="Paste here" />
              </label>
              <button type="button" className="btn" disabled={!slip.trim() || reading !== null} onClick={() => readSlip(slip)}>Fill in the form</button>
            </div>
          ) : <button type="button" className="btn" onClick={() => setPasting(true)}><Camera className="size-4" aria-hidden="true" />Scan a bet slip</button>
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
            <select className="field" value={f.market} onChange={(e) => setMarket(e.target.value as BetMarket)}>{BET_MARKETS.map((m) => <option key={m}>{m}</option>)}</select></label>
        </div>
        {hasLegs ? <LegsEditor legs={legs} onChange={setLegs} invalid={Boolean(errors.legs)} /> : (
          <>
            {input("event", "Game", { placeholder: "BUF @ KC" })}
            {input("selection", "Selection", { placeholder: "KC −3.5" })}
            {f.market === "Parlay" ? <button type="button" className="btn" onClick={() => setLegs([blankLeg(f.league), blankLeg(f.league)])}>List each pick</button> : null}
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          {/* The iPhone number pad has no minus key, so odds use the full keyboard. */}
          {input("odds", "Odds", { placeholder: "-110" })}
          {input("stake", "Stake ($)", { placeholder: "25", inputMode: "decimal" })}
        </div>
        <p className="min-h-5 text-sm text-muted" aria-live="polite">
          {odds !== null ? <>Breaks even at {pct(impliedProbability(odds), 1)}.{stake > 0 ? ` Wins ${money(profitOnWin(odds, stake))} profit.` : ""}</> : null}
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
