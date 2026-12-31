"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMyBooks } from "@/lib/use-books";
import { atMine, bookLabel } from "@/lib/books";
import { saveBet } from "@/lib/bet-store";
import { money, pct } from "@/lib/format";
import { LEAGUE_LIST } from "@/lib/leagues";
import { formatAmerican, formatLine, impliedProbability, profitOnWin } from "@/lib/odds";
import type { SharedBet } from "@/lib/shared-bet";
import type { SlipResult } from "@/lib/slip";
import { reportSlip, type CheckPick, type PickPrice, type Verdict } from "@/lib/slip-check";
import { parseMoney, parseOdds } from "@/lib/typed";
import { useSharedBet } from "@/lib/use-shared-bet";
import { BET_MARKETS, type BetLeg, type BetMarket, type LeagueId } from "@/lib/types";
import { BetForm } from "./bet-form";
import { blankLeg, LegsEditor } from "./legs-editor";
import { LocalTime } from "./local-time";
import { isSlip, SlipReader, SlipReview } from "./slip-reader";
import { LeagueTag } from "./ui";

interface Fields { league: LeagueId; market: BetMarket; event: string; selection: string; odds: string; stake: string; book: string }
const BLANK: Fields = { league: "nfl", market: "Moneyline", event: "", selection: "", odds: "", stake: "", book: "" };
/** Used to show costs when no stake was given. */
const EXAMPLE_STAKE = 10;

interface Checked { fields: Fields; legs: BetLeg[]; picks: CheckPick[]; prices: PickPrice[]; odds: number; stake: number | null }

/** Starts with the bet in the page's link, when it came from a shared bet. */
export function SlipCheck() {
  const shared = useSharedBet();
  return <Checker key={shared?.code ?? ""} shared={shared?.bet ?? null} />;
}

function Checker({ shared }: { shared: SharedBet | null }) {
  const [f, setF] = useState<Fields>(shared ? { league: shared.league, market: shared.market, event: shared.event, selection: shared.selection, book: shared.book, odds: formatAmerican(shared.odds), stake: "" } : BLANK);
  const [legs, setLegs] = useState<BetLeg[]>(shared?.legs ?? []);
  const [review, setReview] = useState<SlipResult | null>(null);
  const [typing, setTyping] = useState(Boolean(shared));
  const [errors, setErrors] = useState<Partial<Record<"selection" | "odds" | "stake" | "legs" | "form", string>>>({});
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [tracking, setTracking] = useState(false);
  const [saved, setSaved] = useState(false);
  const report = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (shared) form.current?.requestSubmit(); }, [shared]);

  const isParlay = f.market === "Parlay";
  const check = async (fields: Fields, picked: BetLeg[]) => {
    const parlay = fields.market === "Parlay";
    const odds = parseOdds(fields.odds);
    const stake = fields.stake.trim() ? parseMoney(fields.stake) : null;
    const next: typeof errors = {};
    if (parlay ? picked.length < 2 || picked.some((l) => !l.selection.trim()) : !fields.selection.trim()) next[parlay ? "legs" : "selection"] = parlay ? "Fill in what each pick is." : "Enter what you'd bet on.";
    if (odds === null) next.odds = "Enter American odds such as -110 or +120.";
    if (fields.stake.trim() && !(stake! > 0)) next.stake = "Enter an amount above 0, or leave it empty.";
    setErrors(next);
    setChecked(null);
    setSaved(false);
    if (Object.keys(next).length || odds === null) return;
    const picks = (parlay ? picked : [fields]).map((p): CheckPick => ({ league: p.league, market: p.market, event: p.event.trim(), selection: p.selection.trim() }));
    setBusy(true);
    try {
      const response = await fetch("/api/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ picks }), signal: AbortSignal.timeout(40_000) });
      if (!response.ok) throw new Error(String(response.status));
      const { prices } = (await response.json()) as { prices: PickPrice[] };
      setChecked({ fields, legs: picked, picks, prices, odds, stake });
      setTimeout(() => { report.current?.focus({ preventScroll: true }); report.current?.scrollIntoView({ block: "start" }); });
    } catch {
      setErrors({ form: "Couldn't load today's prices. Try again in a minute." });
    } finally {
      setBusy(false);
    }
  };

  const read = (r: SlipResult) => {
    setReview(r);
    setChecked(null);
    setTyping(true);
    if (!isSlip(r)) return;
    const fields: Fields = {
      league: r.league ?? "nfl", market: r.market ?? "Moneyline", event: r.event ?? "", selection: r.selection ?? "",
      odds: r.odds === undefined ? "" : formatAmerican(r.odds), stake: r.stake === undefined ? "" : String(r.stake), book: r.book ?? "",
    };
    const picks = r.legs ?? (fields.market === "Parlay" ? [blankLeg(fields.league), blankLeg(fields.league)] : []);
    setF(fields);
    setLegs(picks);
    void check(fields, picks);
  };
  const restart = () => { setF(BLANK); setLegs([]); setReview(null); setChecked(null); setErrors({}); setTyping(false); setSaved(false); window.scrollTo(0, 0); };

  const text = (key: "event" | "selection" | "odds" | "stake" | "book", label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => {
    const error = key === "event" || key === "book" ? undefined : errors[key];
    return (
      <label className="grid content-start gap-1.5 text-sm">
        <span className="text-muted">{label}</span>
        <input name={key} className="field" value={f[key]} maxLength={120} autoComplete="off" onChange={(e) => setF({ ...f, [key]: e.target.value })} aria-invalid={error ? true : undefined} aria-describedby={error ? `check-${key}` : undefined} {...props} />
        {error ? <span id={`check-${key}`} role="alert" className="text-xs text-loss">{error}</span> : null}
      </label>
    );
  };

  const first = checked?.prices[0];
  return (
    <div className="mx-auto max-w-2xl">
      <div ref={report} tabIndex={-1} className="scroll-mt-20 outline-none" aria-live="polite">
        {checked ? (
          <div className="mb-6">
            <Report checked={checked} />
            {saved ? <p className="mt-3 text-sm text-accent">Saved. <Link href="/bets" className="underline">See your bets</Link></p> : null}
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button type="button" className="btn" onClick={restart}>Check another</button>
              <button type="button" className="btn" disabled={saved} onClick={() => setTracking(true)}>I placed it, track it</button>
            </div>
          </div>
        ) : null}
      </div>
      {typing ? null : (
        <div className="grid gap-3">
          <SlipReader onRead={read} />
          <button type="button" className="btn" onClick={() => setTyping(true)}>Type it in instead</button>
        </div>
      )}
      {typing ? (
        <form ref={form} noValidate className="card grid gap-4 p-4" onSubmit={(e) => { e.preventDefault(); void check(f, legs); }}>
          <h2 className="font-semibold">{checked ? "Your bet" : "What's the bet?"}</h2>
          <SlipReview result={review} />
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-sm"><span className="text-muted">League</span>
              <select className="field" value={f.league} onChange={(e) => setF({ ...f, league: e.target.value as LeagueId })}>{LEAGUE_LIST.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
            <label className="grid gap-1.5 text-sm"><span className="text-muted">Bet type</span>
              <select className="field" value={f.market} onChange={(e) => { const market = e.target.value as BetMarket; setF({ ...f, market }); if (market === "Parlay" && legs.length < 2) setLegs([blankLeg(f.league), blankLeg(f.league)]); }}>{BET_MARKETS.filter((m) => m !== "Other").map((m) => <option key={m}>{m}</option>)}</select></label>
          </div>
          {isParlay ? <LegsEditor legs={legs} onChange={setLegs} invalid={Boolean(errors.legs)} results={false} /> : (
            <>
              {text("event", "Game", { placeholder: "BUF @ KC" })}
              {text("selection", "Selection", { placeholder: f.market === "Player prop" ? "Josh Allen Over 249.5 Passing Yards" : f.market === "Total" ? "Over 47.5" : f.market === "Spread" ? "KC -3.5" : "KC" })}
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            {text("odds", "Odds", { placeholder: "-110" })}
            {text("stake", "Stake ($, optional)", { placeholder: "25", inputMode: "decimal" })}
          </div>
          {errors.form ? <p role="alert" className="text-sm text-loss">{errors.form}</p> : null}
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Checking…" : checked ? "Check again" : "Check this bet"}</button>
        </form>
      ) : null}
      <p className="mt-4 text-sm text-muted">Only the picks are sent, to look up their prices. Your stake and photo stay on this device, and nothing is stored.</p>
      {tracking && checked ? (
        <BetForm
          initial={{
            league: checked.fields.league, market: checked.fields.market, event: checked.fields.event.trim(), selection: checked.fields.selection.trim(), book: checked.fields.book, odds: checked.odds,
            stake: checked.stake ?? undefined, legs: checked.fields.market === "Parlay" ? checked.legs : undefined,
            startsAt: checked.prices.length === 1 && first?.found ? first.startsAt : undefined,
          }}
          onClose={() => setTracking(false)}
          onSave={(bet) => {
            if (!saveBet(bet)) return "This browser refused to save the bet. Private browsing or full storage can cause this.";
            setTracking(false);
            setSaved(true);
            return null;
          }}
        />
      ) : null}
    </div>
  );
}

const VERDICT: Record<Verdict, { title: string; style: string }> = {
  better: { title: "Good price", style: "text-gain" },
  typical: { title: "Normal price", style: "text-ink" },
  poor: { title: "Expensive", style: "text-loss" },
  suspicious: { title: "Too good, so check it", style: "text-warn" },
};

const oneIn = (p: number) => { const n = 1 / p; return n >= 1000 ? "less than 1 in 1,000" : `1 in ${n < 10 ? n.toFixed(1).replace(".0", "") : Math.round(n)}`; };
const cents = (x: number) => `${Math.round(x * 100)}¢`;

function Report({ checked: { picks, prices, odds, stake } }: { checked: Checked }) {
  const r = reportSlip(prices, odds);
  const isParlay = picks.length > 1;
  const amount = stake ?? EXAMPLE_STAKE;
  const found = prices.filter((p) => p.found);
  const judged = found.filter((p) => p.fair !== null);
  const oldest = found.flatMap((p) => (p.pricesAt ? [p.pricesAt] : [])).sort()[0];
  const missing = prices.length - judged.length;
  return (
    <>
      <section className="card p-5" aria-label="Result">
        {r.verdict && r.fair !== null && r.edge !== null ? (
          <>
            <h2 className={`text-3xl font-bold tracking-tight ${VERDICT[r.verdict].style}`}>{VERDICT[r.verdict].title}</h2>
            <p className="mt-2 leading-relaxed">
              {r.verdict === "suspicious" ? "This pays far more than other books' prices suggest. Check the line and odds. It could be a boost, a misread slip or a price that has moved."
                : Math.abs(r.edge * amount) < 0.005 ? "This is right at the fair price."
                : r.edge < 0 ? <>On average, a {money(amount)} bet like this <strong>loses about {money(-r.edge * amount)}</strong>.</>
                : <>This pays slightly more than the fair price, worth about <strong>{money(r.edge * amount)}</strong> on average for a {money(amount)} bet. Most of the time that&apos;s too small to notice.</>}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-raised p-3"><dt className="text-muted">Fair win chance</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{pct(r.fair, 1)}</dd><dd className="text-xs text-muted">{oneIn(r.fair)}</dd></div>
              <div className="rounded-lg bg-raised p-3"><dt className="text-muted">Needs to break even</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{pct(impliedProbability(odds), 1)}</dd><dd className="text-xs text-muted">at {formatAmerican(odds)}</dd></div>
            </dl>
            {r.singlesEdge !== null && r.edge < 0 && -r.edge > -r.singlesEdge ? (
              <p className="mt-4 rounded-lg bg-warn-soft px-3 py-2 text-sm leading-relaxed text-warn">This parlay costs about {cents(-r.edge)} of every dollar bet. The same picks as separate bets would cost about {cents(-r.singlesEdge)}.</p>
            ) : null}
          </>
        ) : (
          <>
            <h2 className="text-xl font-bold tracking-tight">{r.sameGame ? "Can't judge a same-game parlay" : judged.length ? "Can't judge the whole parlay" : "Can't judge this one"}</h2>
            <p className="mt-2 leading-relaxed text-muted">
              {r.sameGame ? "Picks from one game affect each other, so their chances can't just be multiplied. Books usually build a bigger margin into these."
                : isParlay && judged.length ? `${missing} of its ${prices.length} picks couldn't be judged. See below.` : isParlay ? "None of its picks could be judged. See below." : "See the reason below."}
            </p>
          </>
        )}
      </section>
      <ul className="card mt-3 divide-y divide-line">
        {picks.map((pick, i) => <PriceRow key={i} pick={pick} price={prices[i]} slipOdds={isParlay ? null : odds} stake={amount} />)}
      </ul>
      <p className="mt-3 text-sm text-muted">
        {oldest ? <>Compared with prices from <LocalTime iso={oldest} />, which may have moved. </> : null}
        The fair chance is the average of the sportsbooks&apos; prices without their margin. It&apos;s an estimate, not a prediction or advice.
      </p>
    </>
  );
}

const WHY = {
  wording: "This kind of bet can't be compared. Whole-game winners, spreads, totals and player props can.",
  name: "More than one upcoming fight matches that name. Add the first name, or who they're fighting.",
  game: "No upcoming game matches. Check the teams and league.",
  price: "No sportsbook we follow lists this right now.",
};

function PriceRow({ pick, price, slipOdds, stake }: { pick: CheckPick; price: PickPrice; slipOdds: number | null; stake: number }) {
  const mine = useMyBooks() ?? [];
  const best = price.found ? atMine(price.quotes, mine, (q) => q.book)[0] : null;
  const extra = best && slipOdds !== null ? profitOnWin(best.odds, stake) - profitOnWin(slipOdds, stake) : 0;
  return (
    <li className="px-4 py-3">
      <p className="font-medium break-words">{pick.selection}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted"><LeagueTag league={pick.league} /> {price.found ? <>{price.event} · <LocalTime iso={price.startsAt} /></> : pick.event}</p>
      {price.found && best ? (
        <>
          <p className="mt-2 text-sm">{extra >= 0.005 ? <><strong className="text-gain">{bookLabel(best.book, mine)} pays {formatAmerican(best.odds)}</strong>, {money(extra)} more if {money(stake)} wins.</> : slipOdds !== null ? mine.length ? "None of your sportsbooks pays more." : "No other listed book pays more." : <>Best single price: <strong>{formatAmerican(best.odds)}</strong> at {bookLabel(best.book, mine)}.{price.fair === null ? "" : ` Fair chance ${pct(price.fair)}.`}</>}</p>
          {price.fair === null ? <p className="mt-1 text-xs text-muted">Books only price one side of this line, so its fair chance can&apos;t be worked out.</p> : price.books < 3 ? <p className="mt-1 text-xs text-muted">Only {price.books} {price.books === 1 ? "book lists" : "books list"} this line, so the estimate is rough.</p> : null}
          {price.quotes.length > 1 ? (
            <details className="mt-1 text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center text-muted hover:text-ink">All {price.quotes.length} prices</summary>
              <ul className="grid gap-1.5 pb-1">{price.quotes.map((q, i) => <li key={i} className="flex justify-between gap-4"><span>{q.book}</span><span className="tabular-nums">{formatAmerican(q.odds)}</span></li>)}</ul>
            </details>
          ) : null}
        </>
      ) : !price.found ? <p className="mt-2 text-sm text-warn">{price.why === "line" ? `No book lists that line now.${price.line === undefined ? "" : ` The usual line is ${lineText(pick, price.line)}.`}` : WHY[price.why]}</p> : null}
    </li>
  );
}

const lineText = (pick: CheckPick, line: number) => (pick.market === "Spread" ? formatLine(line) : String(line));
