"use client";

import { Bell, BellPlus, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { alertStore, turnOnAlerts, updateAlerts } from "@/lib/alerts-client";
import { parseDraft, type BetDraft } from "@/lib/bet-link";
import { atMine, isMine } from "@/lib/books";
import { money } from "@/lib/format";
import { formatAmerican, profitOnWin } from "@/lib/odds";
import { setBuilding } from "@/lib/parlay-store";
import { parseOdds } from "@/lib/typed";
import type { PickPrice } from "@/lib/slip-check";
import { useMyBooks } from "@/lib/use-books";
import { addWatch, isChoosing, readWatches, removeWatch, setChoosing, useChoosing } from "@/lib/watch-store";
import { MAX_WATCHES, pays, targetsFor, type Watch } from "@/lib/watches";
import { AlertHelp, useSupport, useTopics } from "./alerts-card";

const PRICE = 'a[href^="/bets?track=1"]';

/** Starts or stops choosing a price to watch, on pages that show prices. */
export function PriceAlertSwitch() {
  const isOn = useChoosing();
  return (
    <button type="button" aria-pressed={isOn} onClick={() => { setBuilding(false); setChoosing(!isOn); }}
      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium ${isOn ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-muted hover:text-ink"}`}>
      <BellPlus className="size-4" aria-hidden="true" />{isOn ? "Tap a price" : "Set a price alert"}
    </button>
  );
}

/** While choosing, tapping any price asks which odds to wait for instead of opening the bet form. */
export function PriceAlertAgent() {
  const isOn = useChoosing();
  const path = usePathname();
  const [draft, setDraft] = useState<BetDraft | null>(null);
  useEffect(() => {
    const tap = (e: MouseEvent) => {
      if (!isChoosing() || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
      const href = e.target.closest(PRICE)?.getAttribute("href");
      const pick = href && parseDraft(new URLSearchParams(href.slice(href.indexOf("?"))));
      if (!pick) return;
      e.preventDefault();
      e.stopPropagation();
      setDraft(pick);
    };
    window.addEventListener("click", tap, true);
    return () => window.removeEventListener("click", tap, true);
  }, []);
  // The alerts page shows no prices to tap.
  return (
    <>
      {isOn && path !== "/alerts" && !draft ? (
        <aside aria-label="Price alert" className="parlay-bar fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-xl items-center gap-1 rounded-2xl border border-accent bg-card p-1.5 shadow-lg md:bottom-4 md:left-24 lg:left-60">
          <p role="status" className="flex min-w-0 flex-1 items-center gap-2 px-2.5 text-sm font-semibold"><Bell className="size-4 shrink-0 text-accent" aria-hidden="true" />Tap the price you want to watch</p>
          <button type="button" aria-label="Stop choosing" className="flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => setChoosing(false)}><X className="size-5" aria-hidden="true" /></button>
        </aside>
      ) : null}
      {draft ? <WatchDialog draft={draft} onClose={() => { setDraft(null); setChoosing(false); }} /> : null}
    </>
  );
}

const PROBLEM = {
  started: "This game has already started.",
  full: `You can watch up to ${MAX_WATCHES} prices. Remove one first.`,
  refused: "This browser refused to save that.",
};

function WatchDialog({ draft, onClose }: { draft: BetDraft; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const books = useMyBooks();
  const topics = useTopics();
  const support = useSupport();
  const [best, setBest] = useState<{ odds: number; book: string } | null>(null);
  const [isLooking, setIsLooking] = useState(true);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"" | "ok" | "later">("");

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    heading.current?.focus();
  }, [done]);
  // The price tapped may not be the best one at their sportsbooks.
  useEffect(() => {
    let isGone = false;
    const { league, event, market, selection } = draft;
    fetch("/api/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ picks: [{ league, event, market, selection }] }), signal: AbortSignal.timeout(20_000) })
      .then(async (r) => (r.ok ? ((await r.json()) as { prices: PickPrice[] }).prices[0] : null)).catch(() => null)
      .then((price) => {
        if (isGone) return;
        if (price?.found) setBest(atMine(price.quotes, books ?? [], (q) => q.book)[0]);
        setIsLooking(false);
      });
    return () => { isGone = true; };
  }, [draft, books]);

  const now = best ?? { odds: draft.odds, book: draft.book };
  const isTheirs = isMine(now.book, books ?? []);
  const choices = targetsFor(now.odds);
  const value = text ?? formatAmerican(choices[1]);
  const target = parseOdds(value);

  const save = async () => {
    if (!topics || !books || !draft.startsAt) return;
    if (target === null) return setError("Enter American odds such as -110 or +120.");
    if (isTheirs && pays(now.odds, target)) return setError(`${now.book} already pays ${formatAmerican(now.odds)}. Pick a better price than that.`);
    const watch: Watch = { id: crypto.randomUUID(), league: draft.league, event: draft.event, market: draft.market, selection: draft.selection, startsAt: draft.startsAt, target };
    const before = readWatches();
    const saved = addWatch(watch);
    if (saved !== "ok") return setError(PROBLEM[saved]);
    setBusy(true);
    setError("");
    const next = { ...topics, watches: readWatches(), books };
    if (alertStore.read()) {
      setDone((await updateAlerts(next)) ? "ok" : "later");
    } else {
      const problem = await turnOnAlerts(next);
      if (problem) {
        // An alert that can't reach them would only look like it works.
        removeWatch(watch.id);
        const replaced = before.find((w) => w.league === watch.league && w.event === watch.event && w.market === watch.market && w.selection === watch.selection);
        if (replaced) addWatch(replaced);
        setError(problem);
      } else setDone("ok");
    }
    setBusy(false);
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby={`${id}-title`} className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-2xl border border-line bg-card p-5 text-ink">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 ref={heading} tabIndex={-1} id={`${id}-title`} className="text-xl font-bold tracking-tight outline-none!">{done ? "Watching this price" : "Set a price alert"}</h2>
          <p className="mt-1 font-medium break-words">{draft.selection}{draft.market === "Moneyline" ? " to win" : ""}</p>
          <p className="text-sm break-words text-muted">{draft.event}</p>
        </div>
        <button type="button" aria-label="Close" className="-mt-1.5 -mr-2 flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => dialog.current?.close()}><X className="size-5" aria-hidden="true" /></button>
      </div>
      {done ? (
        <>
          <p className="mt-4 text-sm leading-relaxed">{done === "ok" ? <>You&apos;ll get one notification if it pays <strong>{value}</strong> or better before the game{books?.length ? " at one of your sportsbooks" : ""}.</> : <>Saved on this device, but we couldn&apos;t reach the server. It&apos;ll try again the next time you open the app.</>}</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Link href="/alerts" className="btn" onClick={onClose}>See my alerts</Link>
            <button type="button" className="btn btn-primary" onClick={() => dialog.current?.close()}>Done</button>
          </div>
        </>
      ) : support && support !== "yes" ? <p className="mt-4 text-sm leading-relaxed text-muted"><AlertHelp state={support} /></p> : (
        <form noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <p role="status" className="mt-4 text-sm text-muted">{isLooking ? "Finding the best price now…" : <>Best now: <strong className="text-ink">{formatAmerican(now.odds)}</strong> at {now.book}{isTheirs ? "" : ", which isn't one of yours"}</>}</p>
          <label className="mt-4 block text-sm font-medium" htmlFor={`${id}-odds`}>Tell me when it pays</label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {choices.map((c) => <button key={c} type="button" aria-pressed={target === c} onClick={() => { setText(formatAmerican(c)); setError(""); }} className={`min-h-11 cursor-pointer rounded-xl border text-sm font-semibold tabular-nums ${target === c ? "border-accent bg-accent-soft text-accent" : "border-line bg-raised hover:border-muted"}`}>{formatAmerican(c)}</button>)}
          </div>
          <div className="mt-2 flex items-center gap-3">
            <input id={`${id}-odds`} className="field w-28!" value={value} autoComplete="off" maxLength={8} aria-invalid={error ? true : undefined} aria-describedby={`${id}-error`} onChange={(e) => { setText(e.target.value); setError(""); }} />
            <span className="text-sm">or better</span>
          </div>
          {target !== null && !pays(now.odds, target) ? <p className="mt-2 text-sm text-muted">A $10 bet would win {money(profitOnWin(target, 10))} instead of {money(profitOnWin(now.odds, 10))}.</p> : null}
          <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-loss empty:hidden">{error}</p>
          <button type="submit" className="btn btn-primary mt-4 w-full" disabled={busy || isLooking || !topics || !books}><Bell className="size-4" aria-hidden="true" />{busy ? "Saving…" : "Watch this price"}</button>
          <p className="mt-3 text-xs leading-relaxed text-muted">Our prices update about once a day, so this catches overnight moves but can miss quick ones.{draft.market === "Moneyline" ? "" : " It watches this exact line."} To check it, we store this bet{books?.length ? ", your price and your sportsbooks" : " and your price"}.</p>
        </form>
      )}
    </dialog>
  );
}
