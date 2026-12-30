"use client";

import { useEffect, useRef, useState } from "react";
import { saveLimit, useBets, useLimit } from "@/lib/bet-store";
import { money } from "@/lib/format";
import { limitLevel, staked, type SpendingLimit } from "@/lib/limits";
import { parseMoney } from "@/lib/typed";

const NAME = { week: "This week", month: "This month" } as const;
const BAR = { ok: "bg-accent", near: "bg-warn", over: "bg-loss" } as const;

/** Progress toward the person's own spending limit. `compact` hides itself until one is set. */
export function LimitCard({ compact = false }: { compact?: boolean }) {
  const bets = useBets();
  const limit = useLimit();
  const [editing, setEditing] = useState(false);
  if (bets === null) return null;
  const on = limit !== null && limit.amount > 0;
  if (!on && compact) return null;
  const used = on ? staked(bets, limit.period, new Date()) : 0;
  const level = on ? limitLevel(used, limit.amount) : "ok";
  const left = on ? limit.amount - used : 0;
  return (
    <section aria-label="Spending limit" className="card mt-3 p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm text-muted">{on ? `${NAME[limit.period]}'s bets` : "Spending limit"}</h2>
          {on ? (
            <p className="mt-1 text-lg font-semibold tabular-nums">{money(used)} <span className="text-sm font-normal text-muted">of {money(limit.amount)}</span></p>
          ) : <p className="mt-1 text-sm">Set a weekly or monthly amount and get a warning before you pass it.</p>}
        </div>
        {!compact ? <button type="button" className="btn shrink-0" onClick={() => setEditing(true)}>{on ? "Change" : "Set limit"}</button> : null}
      </div>
      {on ? (
        <>
          <div role="progressbar" aria-label="Limit used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round((used / limit.amount) * 100))} className="mt-3 h-2 overflow-hidden rounded-full bg-raised">
            <div className={`h-full rounded-full ${BAR[level]}`} style={{ width: `${Math.min(100, (used / limit.amount) * 100)}%` }} />
          </div>
          <p className={`mt-2 text-sm ${level === "over" ? "text-loss" : level === "near" ? "text-warn" : "text-muted"}`}>
            {level === "over" ? `${money(-left)} over your limit. Consider stopping until ${limit.period === "week" ? "Monday" : "next month"}. ` : `${money(left)} left.`}
            {level === "over" ? <a href="tel:18004262537" className="underline">Need help? 1-800-GAMBLER</a> : null}
          </p>
        </>
      ) : null}
      {editing ? <LimitDialog limit={on ? limit : null} onClose={() => setEditing(false)} /> : null}
    </section>
  );
}

function LimitDialog({ limit, onClose }: { limit: SpendingLimit | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState(limit ? String(limit.amount) : "");
  const [period, setPeriod] = useState<SpendingLimit["period"]>(limit?.period ?? "week");
  const [error, setError] = useState("");
  useEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);
  const save = (value: number) => {
    if (saveLimit(value, period)) dialog.current?.close();
    else setError("This browser refused to save the change.");
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseMoney(amount) ?? 0;
    if (value > 0) save(value);
    else setError("Enter an amount above 0, such as 50.");
  };
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="limit-title" className="m-auto w-[calc(100%-1.5rem)] max-w-sm rounded-xl border border-line bg-card p-0 text-ink">
      <form onSubmit={submit} noValidate className="grid gap-4 p-5">
        <h2 id="limit-title" className="text-lg font-semibold">Spending limit</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid content-start gap-1.5 text-sm"><span className="text-muted">Amount ($)</span>
            <input className="field" inputMode="decimal" autoComplete="off" placeholder="50" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? "limit-error" : undefined} /></label>
          <label className="grid content-start gap-1.5 text-sm"><span className="text-muted">Every</span>
            <select className="field" value={period} onChange={(e) => setPeriod(e.target.value as SpendingLimit["period"])}><option value="week">Week</option><option value="month">Month</option></select></label>
        </div>
        {error ? <p id="limit-error" role="alert" className="text-sm text-loss">{error}</p> : null}
        <p className="text-sm text-muted">Counts everything you stake, win or lose. It only sees bets you track here, and it can&apos;t stop a bet in a sportsbook&apos;s app. Those apps have their own limits, which can.</p>
        <button type="submit" className="btn btn-primary">Save limit</button>
        <div className="grid grid-flow-col gap-3">
          {limit ? <button type="button" className="btn" onClick={() => save(0)}>Remove limit</button> : null}
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
