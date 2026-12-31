"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMyBooks } from "@/lib/use-books";
import { atMine, bookLabel, isMine } from "@/lib/books";
import type { BetDraft } from "@/lib/bet-link";
import { saveBet } from "@/lib/bet-store";
import { money, pct } from "@/lib/format";
import { decimalToAmerican, formatAmerican, impliedProbability, profitOnWin } from "@/lib/odds";
import { hasSameGame, parlayBooks } from "@/lib/parlay";
import { clearParlay, removePick, setBuilding, useParlay } from "@/lib/parlay-store";
import { reportSlip, type PickPrice, type Quote } from "@/lib/slip-check";
import { parseMoney } from "@/lib/typed";
import type { Bet } from "@/lib/types";
import { BetForm } from "./bet-form";
import { LocalTime } from "./local-time";
import { Empty, LeagueTag, Section } from "./ui";

const EXAMPLE_STAKE = 10;
type Loaded = { key: string; prices: PickPrice[] | null };

async function look(picks: BetDraft[]): Promise<PickPrice[]> {
  const body = JSON.stringify({ picks: picks.map(({ league, market, event, selection }) => ({ league, market, event, selection })) });
  const response = await fetch("/api/check", { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(40_000) });
  if (!response.ok) throw new Error(String(response.status));
  return ((await response.json()) as { prices: PickPrice[] }).prices;
}

export function ParlayView() {
  const { picks } = useParlay();
  const mine = useMyBooks() ?? [];
  const router = useRouter();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [stakeText, setStakeText] = useState("");
  const [isTracking, setTracking] = useState(false);
  // Changing the picks asks again; `key` also keeps an older answer from showing under newer picks.
  const key = picks.length ? JSON.stringify([attempt, picks]) : "";
  useEffect(() => {
    if (!key) return;
    let isCurrent = true;
    const keep = (prices: PickPrice[] | null) => { if (isCurrent) setLoaded({ key, prices }); };
    look((JSON.parse(key) as [number, BetDraft[]])[1]).then(keep, () => keep(null));
    return () => { isCurrent = false; };
  }, [key]);

  if (!picks.length) {
    return <Empty title="No picks yet">On the Odds page or any game, open <strong className="text-ink">Parlays, alerts and more</strong>, choose Build a parlay, then tap the prices you like. <span className="mt-4 block"><Link href="/games" className="btn btn-primary" onClick={() => setBuilding(true)}>Start with a game</Link></span></Empty>;
  }

  const prices = loaded?.key === key ? loaded.prices : undefined;
  const isParlay = picks.length > 1;
  const sameGame = hasSameGame(picks);
  const books = prices ? parlayBooks(prices) : null;
  // Theirs first; anyone else only when none of theirs has every pick.
  const payouts = atMine(books?.full ?? [], mine, (b) => b.book);
  const best = payouts[0];
  const typed = parseMoney(stakeText);
  const stake = typed && typed > 0 ? typed : EXAMPLE_STAKE;
  const add = () => { setBuilding(true); router.push("/games"); };
  const track = (bet: Bet) => {
    if (!saveBet(bet)) return "This browser refused to save the change. Private browsing or full storage can cause this.";
    clearParlay();
    router.push("/bets");
    return null;
  };

  return (
    <div className="mx-auto max-w-2xl">
      <section aria-live="polite" aria-busy={prices === undefined} className="card p-5">
        {!isParlay ? <><h2 className="text-lg font-semibold">Add one more pick</h2><p className="mt-1 text-sm text-muted">A parlay needs at least two.</p></>
          : prices === undefined ? <p className="text-muted">Checking every sportsbook…</p>
          : prices === null ? <><p>Couldn&apos;t load today&apos;s prices.</p><button type="button" className="btn mt-3" onClick={() => setAttempt(attempt + 1)}>Try again</button></>
          : sameGame ? <SameGame books={books!.full.map((b) => b.book)} />
          : best ? <Payout books={payouts} all={books!.full} mine={mine} prices={prices} stake={stake} isExample={stake !== typed} />
          : <><h2 className="text-lg font-semibold">No single sportsbook to compare</h2><p className="mt-1 text-sm text-muted">{books!.closest ? `We don't have one sportsbook's prices for every pick. ${books!.closest.book} comes closest, with ${books!.closest.has} of ${picks.length}. ` : ""}Try a different line, or remove a pick marked below.</p></>}
        {isParlay && best && !sameGame ? (
          <label className="mt-4 grid gap-1.5 text-sm"><span className="text-muted">Stake ($)</span>
            <input className="field" inputMode="decimal" placeholder={String(EXAMPLE_STAKE)} maxLength={12} autoComplete="off" value={stakeText} onChange={(e) => setStakeText(e.target.value)} /></label>
        ) : null}
      </section>

      <Section title={`Your picks (${picks.length})`}>
        <ul className="card divide-y divide-line">
          {picks.map((p, i) => <PickRow key={`${p.league}${p.event}${p.selection}`} pick={p} price={prices?.[i]} mine={mine} />)}
        </ul>
      </Section>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <button type="button" className="btn" onClick={add}>Add another pick</button>
        {isParlay ? <button type="button" className="btn btn-primary" onClick={() => setTracking(true)}>I placed it, track it</button> : null}
      </div>
      <button type="button" className="btn mt-3 text-loss!" onClick={() => { if (window.confirm("Remove every pick from this parlay?")) clearParlay(); }}>Clear parlay</button>
      <p className="mt-4 text-xs leading-relaxed text-muted">Prices are from our last check and may have moved, so confirm the payout on your sportsbook&apos;s slip. This app doesn&apos;t place bets.</p>

      {isTracking ? (
        <BetForm onSave={track} onClose={() => setTracking(false)} initial={{
          league: picks[0].league, event: "", market: "Parlay", selection: "", stake: typed && typed > 0 ? typed : undefined,
          // The payout of a same-game parlay is the sportsbook's own, so it's left to be typed in.
          book: sameGame ? "" : best?.book ?? "", odds: sameGame ? undefined : best?.odds, fromSampleData: picks.some((p) => p.fromSampleData),
          legs: picks.map(({ league, event, market, selection }) => ({ league, event, market, selection, result: "pending" })),
        }} />
      ) : null}
    </div>
  );
}

function SameGame({ books }: { books: string[] }) {
  return (
    <>
      <h2 className="text-lg font-semibold">Same-game parlay</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">Picks from one game affect each other, so the sportsbook sets its own payout and we can&apos;t work it out here. It&apos;s usually lower than multiplying the prices. {books.length ? `We have prices for every pick at ${books.join(", ")}. Compare the payout on their slips.` : "We don't have one sportsbook's prices for every pick, so check the payout in your own app."}</p>
    </>
  );
}

function Payout({ books, all, mine, prices, stake, isExample }: { books: Quote[]; all: Quote[]; mine: readonly string[]; prices: PickPrice[]; stake: number; isExample: boolean }) {
  const [best, second] = books;
  const { fair, edge, singlesEdge } = reportSlip(prices, best.odds);
  const cents = (x: number) => `${(x * 100).toFixed(1)}¢`;
  return (
    <>
      <p className="text-sm text-muted">{!isMine(best.book, mine) ? "None of your sportsbooks has every price" : books.length > 1 ? "Best payout" : all.length > 1 ? "The only one of yours with every price" : "The only sportsbook we have every price for"}</p>
      <h2 className="mt-0.5 text-2xl font-bold tracking-tight">{bookLabel(best.book, mine)} <span className="tabular-nums text-accent">{formatAmerican(best.odds)}</span></h2>
      <p className="mt-1 text-sm">{isExample ? `A ${money(stake)} bet` : money(stake)} wins <strong className="tabular-nums">{money(profitOnWin(best.odds, stake))}</strong>.{second && profitOnWin(best.odds, stake) - profitOnWin(second.odds, stake) >= 0.005 ? ` That's ${money(profitOnWin(best.odds, stake) - profitOnWin(second.odds, stake))} more than ${second.book}.` : ""}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg bg-raised p-3"><dt className="text-muted">Fair chance to hit</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{fair === null ? "Unknown" : pct(fair, 1)}</dd>{fair === null ? null : <dd className="text-xs text-muted">worth about {formatAmerican(decimalToAmerican(1 / fair))}</dd>}</div>
        <div className="rounded-lg bg-raised p-3"><dt className="text-muted">Needs to break even</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{pct(impliedProbability(best.odds), 1)}</dd><dd className="text-xs text-muted">at {formatAmerican(best.odds)}</dd></div>
      </dl>
      {fair === null ? <p className="mt-3 text-xs text-muted">A pick below doesn&apos;t have prices on both sides, so its chance can&apos;t be worked out.</p> : null}
      {edge !== null && singlesEdge !== null && edge < 0 && -edge > -singlesEdge ? <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm leading-relaxed text-warn">On average this costs about {cents(-edge)} of every dollar bet. The same picks as separate bets would cost about {cents(-singlesEdge)}.</p> : null}
      {all.length > 1 ? (
        <details className="mt-2 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center text-muted hover:text-ink">All {all.length} payouts</summary>
          <ul className="grid gap-1.5 pb-1">{all.map((b) => <li key={b.book} className="flex justify-between gap-4"><span>{b.book}</span><span className="tabular-nums">{formatAmerican(b.odds)}</span></li>)}</ul>
        </details>
      ) : null}
    </>
  );
}

function PickRow({ pick, price, mine }: { pick: BetDraft; price?: PickPrice; mine: readonly string[] }) {
  const top = price?.found ? atMine(price.quotes, mine, (q) => q.book)[0] : null;
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium break-words">{pick.selection}{pick.market === "Moneyline" ? " to win" : ""}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted"><LeagueTag league={pick.league} /> {pick.event}{pick.startsAt ? <> · <LocalTime iso={pick.startsAt} /></> : null}</p>
        {price?.found && top ? <p className="mt-1 text-sm text-muted">Best alone: <span className="tabular-nums text-ink">{formatAmerican(top.odds)}</span> at {bookLabel(top.book, mine)}</p>
          : price && !price.found ? <p className="mt-1 text-sm text-warn">{price.why === "game" ? "This game has started or isn't listed." : price.why === "line" ? "We don't see that line at any sportsbook now." : "No price for this right now."}</p> : null}
      </div>
      <button type="button" aria-label={`Remove ${pick.selection}`} className="flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-loss" onClick={() => removePick(pick)}><Trash2 className="size-4" aria-hidden="true" /></button>
    </li>
  );
}
