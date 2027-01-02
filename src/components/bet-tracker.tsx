"use client";

import { FILE_NAME } from "@/lib/brand";
import { CalendarRange, Camera, Check, Download, FlipHorizontal2, Minus, Pencil, Plus, Share, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { deleteBet, importBets, parseBets, saveBet, useBets } from "@/lib/bet-store";
import { parseDraft, type BetDraft } from "@/lib/bet-link";
import { betProfit, isOverdue, betsToCsv, groupSummaries, profitHistory } from "@/lib/bets";
import { closingEdge } from "@/lib/closing";
import { sampleBets } from "@/lib/data/sample/bets";
import { localDate, money } from "@/lib/format";
import { LEAGUES } from "@/lib/leagues";
import { formatAmerican, profitOnWin } from "@/lib/odds";
import { samePrice } from "@/lib/parlay";
import { setBuilding, tapPick, useParlay } from "@/lib/parlay-store";
import type { Bet, BetResult } from "@/lib/types";
import { useUpkeep } from "@/lib/use-upkeep";
import { announceWins } from "@/lib/wins";
import { BetForm } from "./bet-form";
import { BetStats, Breakdown, ClosingCard } from "./bet-stats";
import { Insights } from "./insights";
import { LimitCard } from "./limit-card";
import { AlertsCard } from "./alerts-card";
import { ProvenCard } from "./proven-card";
import { ProfitChart } from "./profit-chart";
import { ShareDialog } from "./share-dialog";
import { SyncCard } from "./sync-card";
import { Empty, LeagueTag, Loading, Section } from "./ui";

const RESULT = {
  pending: { label: "Open", icon: null, style: "text-warn" },
  won: { label: "Won", icon: Check, style: "text-gain" },
  lost: { label: "Lost", icon: X, style: "text-loss" },
  push: { label: "Push", icon: Minus, style: "text-muted" },
} as const;

const SAVE_FAILED = "This browser refused to save the change. Private browsing or full storage can cause this.";

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BetTracker({ autoSettle, hasPrices, canSync, canProve }: { autoSettle: boolean; hasPrices: boolean; canSync: boolean; canProve: boolean }) {
  const own = useBets();
  const { picks } = useParlay();
  const router = useRouter();
  const draft = parseDraft(useSearchParams());
  const [view, setView] = useState<"mine" | "sample" | null>(null);
  const [form, setForm] = useState<{ initial: Bet | null; paste?: boolean } | null>(null);
  const [filter, setFilter] = useState<"all" | BetResult>("all");
  const [message, setMessage] = useState("");
  const [sharing, setSharing] = useState<{ bet: Bet | null } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const examples = useMemo(() => (own === null ? [] : sampleBets(new Date()).reverse()), [own]);
  useUpkeep({ settle: autoSettle, prices: hasPrices }, own, setMessage);
  if (own === null) return <Loading />;

  const current = view ?? (own.length ? "mine" : "sample");
  const isSample = current === "sample";
  const bets = isSample ? examples : own;
  const shown = bets.filter((b) => filter === "all" || b.result === filter);
  const points = profitHistory(bets);

  const closeForm = () => {
    setForm(null);
    if (draft) router.replace("/bets", { scroll: false });
  };
  /** Back to the prices, with this one as the first pick. */
  const startParlay = () => {
    if (!draft) return;
    if (!picks.some((p) => samePrice(p, draft))) tapPick(draft);
    else setBuilding(true);
    if (window.history.length > 1) router.back();
    else router.replace("/games");
  };
  const save = (bet: Bet) => {
    if (!saveBet(bet)) return SAVE_FAILED;
    setView("mine");
    setMessage("Bet saved.");
    closeForm();
    return null;
  };
  const settle = (bet: Bet, result: BetResult) => {
    const next: Bet = { ...bet, result, settledBy: "you", settledAt: new Date().toISOString() };
    const saved = saveBet(next);
    if (saved) announceWins([next]);
    setMessage(saved ? `Marked ${bet.selection} as ${RESULT[result].label.toLowerCase()}.` : SAVE_FAILED);
  };
  const remove = (bet: Bet) => {
    if (window.confirm(`Delete ${bet.selection} (${bet.event})? This can't be undone.`)) setMessage(deleteBet(bet.id) ? "Bet deleted." : SAVE_FAILED);
  };
  const restore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    const incoming = parseBets(await picked.text());
    if (!incoming.length) return setMessage("No bets found in that file. Choose a backup saved from this page.");
    const added = importBets(incoming);
    if (added !== null) setView("mine");
    setMessage(added === null ? SAVE_FAILED : `Restored ${added} ${added === 1 ? "bet" : "bets"}.`);
  };

  const open: { initial: Bet | BetDraft | null; paste?: boolean } | null = form ?? (draft ? { initial: draft } : null);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Which bets to show" className="grid grid-cols-2 rounded-xl border border-line bg-card p-1">
          {(["mine", "sample"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={current === v} onClick={() => setView(v)}
              className={`min-h-11 cursor-pointer rounded-lg px-4 text-sm font-medium ${current === v ? "bg-accent-soft text-accent" : "text-muted hover:text-ink"}`}>
              {v === "mine" ? `My bets (${own.length})` : "Examples"}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn" onClick={() => setForm({ initial: null, paste: true })}><Camera className="size-4" aria-hidden="true" />Scan slip</button>
          <button type="button" className="btn btn-primary" onClick={() => setForm({ initial: null })}><Plus className="size-4" aria-hidden="true" />Add bet</button>
        </div>
      </div>
      <p role="status" className="text-sm text-accent empty:hidden [&:not(:empty)]:mb-4">{message}</p>
      {isSample ? <p className="mb-4 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">These bets are invented to show how tracking looks. They never mix with yours.</p> : null}

      {!bets.length ? (
        <><Empty title="No bets yet">Add one here, or select a price on the Odds page.</Empty><LimitCard /></>
      ) : (
        <>
          <BetStats bets={bets} />
          <ClosingCard bets={bets} />
          {isSample ? null : <LimitCard />}
          {isSample ? null : (
            <div className="mt-3 flex gap-3">
              {points.length ? <Link href="/bets/recap" className="btn flex-1 px-2!"><CalendarRange className="size-4 shrink-0" aria-hidden="true" />Weekly recap</Link> : null}
              <Link href="/bets/mirror" className="btn flex-1 px-2!"><FlipHorizontal2 className="size-4 shrink-0" aria-hidden="true" />Honest Mirror</Link>
            </div>
          )}
          {points.length ? (
            <Section title="Running profit" action={isSample || !own.some((b) => b.result !== "pending" && !b.fromSampleData) ? undefined : <button type="button" className="btn" onClick={() => setSharing({ bet: null })}><Share className="size-4" aria-hidden="true" />Share</button>} note={points.length < 100 ? `Only ${points.length} settled ${points.length === 1 ? "bet" : "bets"}, so luck explains most of this.` : undefined}>
              <div className="card p-4"><ProfitChart points={points} /></div>
            </Section>
          ) : null}
          <Insights bets={bets} />
          {points.length ? (
            <Section title="Breakdown">
              <div className="grid gap-4 md:grid-cols-2">
                <Breakdown title="League" rows={groupSummaries(bets, (b) => LEAGUES[b.league].label)} />
                <Breakdown title="Bet type" rows={groupSummaries(bets, (b) => b.market)} />
              </div>
            </Section>
          ) : null}
          <Section title="Bet history" note={autoSettle && !isSample ? "Most bets settle themselves the morning after the game, including each pick in a parlay. Open the app within two days of a college basketball game, or settle it yourself. WNBA games and fights always need you. Check results against your sportsbook." : undefined} action={
            <select aria-label="Filter by result" className="field w-36! shrink-0" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value="all">All results</option><option value="pending">Open</option><option value="won">Won</option><option value="lost">Lost</option><option value="push">Push</option>
            </select>
          }>
            {shown.length ? (
              <ul className="card divide-y divide-line">
                {shown.map((b) => <BetRow key={b.id} bet={b} readOnly={isSample} onSettle={settle} onEdit={() => setForm({ initial: b })} onShare={() => setSharing({ bet: b })} onDelete={remove} />)}
              </ul>
            ) : <Empty title="No bets with that result" />}
          </Section>
        </>
      )}

      {canProve ? <ProvenCard bets={own} /> : null}
      {canProve ? <AlertsCard /> : null}
      {canSync ? <SyncCard /> : null}
      <Section title="Backup" note={canSync ? "A copy you keep yourself, in case a device or sync code is lost." : "Your bets are saved only in this browser. Clearing its data deletes them, so keep a backup."}>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn" disabled={!own.length} onClick={() => download(`${FILE_NAME}-bets.json`, JSON.stringify(own, null, 2), "application/json")}><Download className="size-4" aria-hidden="true" />Save backup</button>
          <button type="button" className="btn" disabled={!own.length} onClick={() => download(`${FILE_NAME}-bets.csv`, betsToCsv(own), "text/csv")}><Download className="size-4" aria-hidden="true" />Spreadsheet (CSV)</button>
          <button type="button" className="btn" onClick={() => file.current?.click()}><Upload className="size-4" aria-hidden="true" />Restore backup</button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file" onChange={restore} />
        </div>
      </Section>
      {sharing ? <ShareDialog bet={sharing.bet} bets={own} onClose={() => setSharing(null)} /> : null}
      {open ? <BetForm key={open.initial && "id" in open.initial ? open.initial.id : "new"} initial={open.initial} paste={open.paste} onSave={save} onClose={closeForm} onParlay={draft && !form ? startParlay : undefined} /> : null}
    </>
  );
}

function BetRow({ bet, readOnly, onSettle, onEdit, onShare, onDelete }: {
  bet: Bet; readOnly: boolean; onSettle: (b: Bet, r: BetResult) => void; onEdit: () => void; onShare: () => void; onDelete: (b: Bet) => void;
}) {
  const { label, icon: Icon, style } = RESULT[bet.result];
  const profit = betProfit(bet);
  const [now] = useState(() => Date.now());
  const edge = closingEdge(bet, now);
  return (
    <li className="px-4 py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-medium break-words">{bet.selection} <span className="tabular-nums">{formatAmerican(bet.odds)}</span></p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {bet.legs ? null : <LeagueTag league={bet.league} />}<span>{bet.event}</span><span>{bet.market}</span>{bet.book ? <span>{bet.book}</span> : null}<span>{localDate(bet.placedAt)}</span>
            {bet.settledBy === "app" ? <span title="Settled from the final score">Auto</span> : null}
            {bet.closingOdds !== undefined ? <span>{edge === null ? "Latest price" : "Closed at"} {formatAmerican(bet.closingOdds)}{edge ? <span className={edge > 0 ? "text-gain" : "text-loss"}> ({edge > 0 ? "you did better" : "you did worse"})</span> : null}</span> : null}
            {bet.isBonus ? <span className="rounded bg-accent-soft px-1.5 py-0.5 text-accent">Bonus</span> : null}
            {bet.fromSampleData ? <span className="rounded bg-warn-soft px-1.5 py-0.5 text-warn">Sample</span> : null}
          </p>
        </div>
        <div className="shrink-0 text-right text-sm">
          <p className={`flex items-center justify-end gap-1 font-medium ${style}`}>{Icon ? <Icon className="size-4" aria-hidden="true" /> : null}{label}</p>
          <p className="mt-1 text-xs tabular-nums text-muted">{bet.result !== "pending" ? `${money(profit, true)} on ${money(bet.stake)}` : `${money(bet.stake)} to win ${money(profitOnWin(bet.odds, bet.stake))}`}</p>
        </div>
      </div>
      {bet.legs ? (
        <ul aria-label="Picks" className="mt-3 grid gap-2 border-l-2 border-line pl-3">
          {bet.legs.map((leg, i) => {
            const r = RESULT[leg.result];
            return (
              <li key={i} className="flex items-start justify-between gap-4 text-sm">
                <span className="min-w-0 break-words">{leg.selection}<span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted"><LeagueTag league={leg.league} />{leg.event ? <span>{leg.event}</span> : null}</span></span>
                <span className={`flex shrink-0 items-center gap-1 text-xs font-medium ${r.style}`}>{r.icon ? <r.icon className="size-3.5" aria-hidden="true" /> : null}{r.label}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {bet.legs && bet.result === "pending" && bet.legs.every((l) => l.result === "won" || l.result === "push") ? <p className="mt-2 text-sm text-warn">A pushed pick changes the payout. Check it with your sportsbook, then edit the odds and set the result.</p> : null}
      {!readOnly && isOverdue(bet, now) ? <p className="mt-2 text-sm text-warn">No result found yet. If the game was postponed or canceled, check your sportsbook, then choose the result here.</p> : null}
      {!readOnly ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {bet.result === "pending" ? (["won", "lost", "push"] as const).map((r) => (
            <button key={r} type="button" className="btn px-3!" onClick={() => onSettle(bet, r)}>{RESULT[r].label}</button>
          )) : null}
          <span className="ml-auto flex">
            <button type="button" aria-label={`Share ${bet.selection}`} className="flex size-11 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={onShare}><Share className="size-4" /></button>
            <button type="button" aria-label={`Edit ${bet.selection}`} className="flex size-11 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={onEdit}><Pencil className="size-4" /></button>
            <button type="button" aria-label={`Delete ${bet.selection}`} className="flex size-11 cursor-pointer items-center justify-center text-muted hover:text-loss" onClick={() => onDelete(bet)}><Trash2 className="size-4" /></button>
          </span>
        </div>
      ) : null}
    </li>
  );
}
