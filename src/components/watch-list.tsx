"use client";

import { BellPlus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { bookLabel } from "@/lib/books";
import { formatAmerican } from "@/lib/odds";
import type { PickPrice } from "@/lib/slip-check";
import { useMyBooks } from "@/lib/use-books";
import { removeWatch, setChoosing, useWatches } from "@/lib/watch-store";
import { bestFor, isUpcoming, pays, type Watch } from "@/lib/watches";
import { setBuilding } from "@/lib/parlay-store";
import { useIsOn } from "./alerts-card";
import { LocalTime } from "./local-time";
import { Empty, LeagueTag, Loading } from "./ui";

/** Every price being watched, with where it stands now. */
export function WatchList() {
  const watches = useWatches();
  const books = useMyBooks();
  // The list needs the time, which is only right once it's in someone's browser.
  return watches && books ? <Watching watches={watches} books={books} /> : <Loading />;
}

function Watching({ watches, books }: { watches: Watch[]; books: string[] }) {
  const isOn = useIsOn();
  const [now] = useState(() => Date.now());
  const [prices, setPrices] = useState<Record<string, PickPrice> | "failed" | null>(null);
  const list = watches.filter((w) => isUpcoming(w, now));
  const ids = list.map((w) => w.id).join(" ");
  useEffect(() => {
    if (!ids) return;
    let isGone = false;
    const asked = list;
    fetch("/api/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ picks: asked.map(({ league, event, market, selection }) => ({ league, event, market, selection })) }), signal: AbortSignal.timeout(30_000) })
      .then(async (r) => { if (!r.ok) throw new Error(); return ((await r.json()) as { prices: PickPrice[] }).prices; })
      .then((found) => { if (!isGone) setPrices(Object.fromEntries(asked.map((w, i) => [w.id, found[i]]))); })
      .catch(() => { if (!isGone) setPrices("failed"); });
    return () => { isGone = true; };
    // Only a change to which prices are watched needs a new lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  const add = <Link href="/odds" className="btn btn-primary" onClick={() => { setBuilding(false); setChoosing(true); }}><BellPlus className="size-4" aria-hidden="true" />Set a price alert</Link>;
  if (!list.length) return <Empty title="No price alerts yet"><p className="mb-4">Tap a price on the Odds page or any game, pick the odds you want, and we&apos;ll tell you if it gets there.</p>{add}</Empty>;
  return (
    <>
      {isOn ? null : <p className="mb-3 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">Alerts are off on this device, so these can&apos;t reach you. Turn them on below.</p>}
      <ul className="card divide-y divide-line">
        {list.map((w) => (
          <li key={w.id} className="flex items-start gap-2 py-3 pr-2 pl-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium break-words">{w.selection}{w.market === "Moneyline" ? " to win" : ""} <span className="whitespace-nowrap text-accent tabular-nums">at {formatAmerican(w.target)} or better</span></p>
              <p className="mt-1 text-xs leading-relaxed text-muted"><LeagueTag league={w.league} /> {w.event} · <LocalTime iso={w.startsAt} /></p>
              <Standing watch={w} price={prices === "failed" ? "failed" : prices?.[w.id]} books={books} />
            </div>
            <button type="button" aria-label={`Stop watching ${w.selection}`} className="flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => removeWatch(w.id)}><Trash2 className="size-4" aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Each one notifies you once, then ends when the game starts.</p>{add}
      </div>
    </>
  );
}

function Standing({ watch, price, books }: { watch: Watch; price: PickPrice | "failed" | undefined; books: string[] }) {
  if (!price) return <p className="mt-1.5 text-sm text-muted">Checking the price…</p>;
  if (price === "failed") return <p className="mt-1.5 text-sm text-muted">Couldn&apos;t load the price now.</p>;
  const best = bestFor(watch, price, books);
  if (best) return pays(best.odds, watch.target) ? <p className="mt-1.5 text-sm font-medium text-gain">It&apos;s there: {formatAmerican(best.odds)} at {best.book}. Check it before you bet.</p> : <p className="mt-1.5 text-sm text-muted">Best now: {formatAmerican(best.odds)} at {best.book}</p>;
  const other = bestFor(watch, price, []);
  return <p className="mt-1.5 text-sm text-muted">{other ? `None of your sportsbooks lists this now. Best: ${formatAmerican(other.odds)} at ${bookLabel(other.book, books)}` : "No sportsbook lists this right now."}</p>;
}
