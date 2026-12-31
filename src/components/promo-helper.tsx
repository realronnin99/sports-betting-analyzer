"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { bookKey, bookLabel } from "@/lib/books";
import { money, pct } from "@/lib/format";
import { americanToDecimal, formatAmerican, profitOnWin } from "@/lib/odds";
import { bonusIdeas, bonusPlan, boostBy, coverHedge, evenHedge, judgeBoost, type BonusIdea, type BoostVerdict, type Hedge, type PromoGame } from "@/lib/promos";
import { parseMoney, parseOdds } from "@/lib/typed";
import { useMyBooks } from "@/lib/use-books";
import { LocalTime } from "./local-time";
import { LeagueTag, Section } from "./ui";

const KINDS = [["bonus", "Bonus bet"], ["boost", "Odds boost"], ["hedge", "Hedge a bet"]] as const;
type Kind = (typeof KINDS)[number][0];

export function PromoHelper({ games, books }: { games: PromoGame[] | null; books: string[] }) {
  const [kind, setKind] = useState<Kind>("bonus");
  // Hidden rather than removed, so switching keeps what was typed.
  return (
    <div className="max-w-3xl">
      <div role="group" aria-label="Kind of promo" className="mb-5 grid grid-cols-3 rounded-xl border border-line bg-card p-1">
        {KINDS.map(([k, label]) => <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)} className={`min-h-11 cursor-pointer rounded-lg px-1 text-sm font-medium ${k === kind ? "bg-accent-soft text-accent" : "text-muted hover:text-ink"}`}>{label}</button>)}
      </div>
      <div hidden={kind !== "bonus"}><Bonus games={games} books={books} /></div>
      <div hidden={kind !== "boost"}><Boost /></div>
      <div hidden={kind !== "hedge"}><HedgeBet /></div>
      <p className="mt-6 text-sm leading-relaxed text-muted">What you type stays on this device. Every promo has its own rules, so read its terms before you use it. Never bet more than you can afford to lose.</p>
    </div>
  );
}

const ODDS_ERROR = "Use American odds, such as -110 or +120.";
const MONEY_ERROR = "Enter an amount above 0.";
const readMoney = (text: string) => parseMoney(text) || null;

/** Waits until someone leaves the field before calling it wrong. */
function Field({ label, value, onChange, error, placeholder, numeric = false }: { label: string; value: string; onChange: (value: string) => void; error: string | null; placeholder?: string; numeric?: boolean }) {
  const id = useId();
  const [isTyping, setIsTyping] = useState(false);
  const shown = value.trim() && !isTyping ? error : null;
  return (
    <label className="grid content-start gap-1.5 text-sm">
      <span className="text-muted">{label}</span>
      <input className="field" value={value} placeholder={placeholder} maxLength={12} autoComplete="off" inputMode={numeric ? "decimal" : undefined} aria-invalid={shown ? true : undefined} aria-describedby={shown ? id : undefined}
        onFocus={() => setIsTyping(true)} onBlur={() => setIsTyping(false)} onChange={(e) => onChange(e.target.value)} />
      {shown ? <span id={id} role="alert" className="text-xs text-loss">{shown}</span> : null}
    </label>
  );
}

const Waiting = ({ children }: { children: React.ReactNode }) => <p className="card mt-3 p-4 text-sm text-muted">{children}</p>;

/** What happens each way once both bets are down. */
function Outcomes({ hedge, first, second }: { hedge: Hedge; first: string; second: string }) {
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
      {[[first, hedge.ifWin], [second, hedge.ifLose]].map(([label, value]) => (
        <div key={label as string} className="rounded-lg bg-raised p-3">
          <dt className="break-words text-muted">{label}</dt>
          <dd className={`mt-1 text-xl font-semibold tabular-nums ${(value as number) > 0 ? "text-gain" : (value as number) < 0 ? "text-loss" : ""}`}>{money(value as number, true)}</dd>
        </div>
      ))}
    </dl>
  );
}

const Risks = ({ children }: { children?: React.ReactNode }) => (
  <p className="mt-4 rounded-lg bg-warn-soft px-3 py-2 text-sm leading-relaxed text-warn">{children}This only works if you get both bets at these odds. Check both prices first, then place the bets right after each other.</p>
);

function Bonus({ games, books }: { games: PromoGame[] | null; books: string[] }) {
  const mine = useMyBooks() ?? [];
  const [amount, setAmount] = useState("50");
  const [book, setBook] = useState("");
  const [odds, setOdds] = useState("");
  const [other, setOther] = useState("");
  const [idea, setIdea] = useState<BonusIdea | null>(null);
  const result = useRef<HTMLDivElement>(null);
  const [bonus, o, x] = [readMoney(amount), parseOdds(odds), parseOdds(other)];
  const ideas = bonusIdeas(games ?? [], book, mine);
  const plan = bonus !== null && o !== null && x !== null ? bonusPlan(bonus, o, x) : null;
  const pick = (i: BonusIdea) => {
    setIdea(i);
    setOdds(formatAmerican(i.odds));
    setOther(formatAmerican(i.other));
    setTimeout(() => { result.current?.focus({ preventScroll: true }); result.current?.scrollIntoView({ block: "start" }); });
  };
  // Typed odds may be for another game, so the names no longer apply.
  const typed = (set: (v: string) => void) => (v: string) => { setIdea(null); set(v); };
  const chosen = books.find((b) => bookKey(b) === book);
  return (
    <>
      <div className="card grid grid-cols-2 gap-3 p-4">
        <Field label="Bonus bet ($)" value={amount} onChange={setAmount} error={bonus === null ? MONEY_ERROR : null} numeric />
        <label className="grid content-start gap-1.5 text-sm"><span className="text-muted">Where it is</span>
          <select className="field" value={book} onChange={(e) => { setBook(e.target.value); setIdea(null); setOdds(""); setOther(""); }}><option value="">Any sportsbook</option>{books.map((b) => <option key={b} value={bookKey(b)}>{b}</option>)}</select></label>
      </div>
      <Section title="Good games to use it on" note="These keep the most of your bonus, whoever wins.">
        {ideas.length ? (
          <ul className="card divide-y divide-line overflow-hidden">
            {ideas.map((i) => {
              const own = bonus === null ? null : bonusPlan(bonus, i.odds, i.other);
              return (
                <li key={i.game.id}>
                  <button type="button" aria-pressed={idea?.game.id === i.game.id && idea.book === i.book} onClick={() => pick(i)} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-raised aria-pressed:bg-accent-soft">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium break-words">{i.team} to win <span className="tabular-nums">{formatAmerican(i.odds)}</span> at {bookLabel(i.book, mine)}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted"><LeagueTag league={i.game.league} /> {i.game.event} · <LocalTime iso={i.game.startsAt} /></span>
                      <span className="mt-0.5 block text-xs text-muted">Then {own ? `${money(own.hedge.stake)} on ` : ""}{i.otherTeam} <span className="tabular-nums">{formatAmerican(i.other)}</span> at {bookLabel(i.otherBook, mine)}</span>
                    </span>
                    <span className="shrink-0 text-right"><span className="block text-xl leading-tight font-bold text-accent tabular-nums">{own ? money(own.kept) : pct(i.share)}</span><span className="block text-xs text-muted">either way</span></span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Waiting>{!games ? "Today's prices couldn't be loaded. You can still type in odds below." : chosen ? `No good match at ${chosen} right now. New prices come in about once a day, or type in odds below.` : "No recent prices to compare right now. You can still type in odds below."}</Waiting>}
        {ideas.length ? <p className="mt-2 text-xs leading-relaxed text-muted">Prices are checked about once a day and may have moved. Tap a game to see the full plan.</p> : null}
      </Section>
      <div ref={result} tabIndex={-1} className="scroll-mt-16 outline-none">
        <Section title="Your plan" note={idea ? `${idea.game.event}. Change the odds if they've moved.` : "Pick a game above, or type in your own."}>
          <div className="card grid grid-cols-2 gap-3 p-4">
            <Field label={idea ? `${idea.team} at ${idea.book}` : "Your pick's odds"} value={odds} onChange={typed(setOdds)} error={o === null ? ODDS_ERROR : null} placeholder="+200" />
            <Field label={idea ? `${idea.otherTeam} at ${idea.otherBook}` : "Other side's odds"} value={other} onChange={typed(setOther)} error={x === null ? ODDS_ERROR : null} placeholder="-220" />
          </div>
          <div aria-live="polite">
            {plan && bonus !== null && o !== null && x !== null ? (
              <div className="card mt-3 p-5">
                <h3 className="text-2xl font-bold tracking-tight text-gain">About {money(plan.kept)} ahead either way</h3>
                <ol className="mt-3 grid list-decimal gap-1.5 pl-5 leading-relaxed">
                  <li>Use the {money(bonus)} bonus bet on <strong>{idea?.team ?? "your pick"} at {formatAmerican(o)}</strong>{idea ? ` at ${idea.book}` : ""}.</li>
                  <li>Bet <strong>{money(plan.hedge.stake)}</strong> of your own money on <strong>{idea?.otherTeam ?? "the other side"} at {formatAmerican(x)}</strong>{idea ? ` at ${idea.otherBook}` : " at another sportsbook"}.</li>
                </ol>
                <Outcomes hedge={plan.hedge} first={`If ${idea?.team ?? "your pick"} wins`} second={`If ${idea?.otherTeam ?? "the other side"} wins`} />
                <p className="mt-4 text-sm leading-relaxed text-muted"><strong className="text-ink">Without the second bet:</strong> about a {pct(plan.chance)} chance of {money(plan.win)}, and nothing otherwise. That&apos;s worth about {money(plan.average)} on average.</p>
                <Risks>You need {money(plan.hedge.stake)} of your own money for the second bet. </Risks>
                <p className="mt-3 text-sm leading-relaxed text-muted">This assumes the bonus itself isn&apos;t paid back when you win, which is how most work. Check the smallest odds it allows and when it expires.</p>
              </div>
            ) : <Waiting>Your plan shows here once there&apos;s a bonus amount and odds for both sides.</Waiting>}
          </div>
        </Section>
      </div>
    </>
  );
}

const VERDICT: Record<BoostVerdict, { title: string; style: string }> = {
  good: { title: "Good boost", style: "text-gain" },
  even: { title: "About even", style: "text-ink" },
  poor: { title: "Still costs you", style: "text-loss" },
};

function Boost() {
  const [isPercent, setIsPercent] = useState(false);
  const [usual, setUsual] = useState("");
  const [boost, setBoost] = useState("");
  const [percent, setPercent] = useState("");
  const [other, setOther] = useState("");
  const [amount, setAmount] = useState("10");
  const [u, x, stake] = [parseOdds(usual), parseOdds(other), readMoney(amount)];
  const share = /^\d{1,3}(\.\d+)?%?$/.test(percent.trim()) ? parseFloat(percent) : NaN;
  const typedOdds = parseOdds(boost);
  const boosted = isPercent ? (u !== null && share > 0 ? boostBy(u, share) : null) : typedOdds;
  const isBetter = u !== null && boosted !== null && americanToDecimal(boosted) > americanToDecimal(u);
  const report = u !== null && boosted !== null && x !== null && isBetter ? judgeBoost(u, boosted, x) : null;
  const hedge = boosted !== null && x !== null && stake !== null ? evenHedge(profitOnWin(boosted, stake), -stake, x) : null;
  const worth = report && stake !== null ? report.edge * stake : 0;
  return (
    <>
      <div className="card grid gap-3 p-4">
        <div role="group" aria-label="How the boost is shown" className="flex gap-2">
          {[["New odds", false], ["Percent", true]].map(([label, value]) => <button key={label as string} type="button" aria-pressed={isPercent === value} onClick={() => setIsPercent(value as boolean)} className={`min-h-11 cursor-pointer rounded-full border px-4 text-sm font-medium ${isPercent === value ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-ink"}`}>{label}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Odds before the boost" value={usual} onChange={setUsual} error={u === null ? ODDS_ERROR : null} placeholder="+150" />
          {isPercent ? <Field key="percent" label="Profit boost (%)" value={percent} onChange={setPercent} error={share > 0 ? null : "Enter a percent, such as 30."} placeholder="30" numeric />
            : <Field key="odds" label="Boosted odds" value={boost} onChange={setBoost} error={typedOdds === null ? ODDS_ERROR : u !== null && !isBetter ? "This should pay more than before the boost." : null} placeholder="+200" />}
          <Field label="Other side's odds" value={other} onChange={setOther} error={x === null ? ODDS_ERROR : null} placeholder="-180" />
          <Field label="Your bet ($)" value={amount} onChange={setAmount} error={stake === null ? MONEY_ERROR : null} numeric />
        </div>
        <p className="text-xs leading-relaxed text-muted">The other side shows the bet&apos;s fair chance. For a boost on over 25.5 points, that&apos;s the price of under 25.5. Boosted parlay? Leave it empty and look up its fair chance in the <Link href="/parlay" className="text-accent underline">parlay builder</Link>.</p>
      </div>
      <div aria-live="polite">
        {isBetter && boosted !== null && u !== null && stake !== null ? (
          <div className="card mt-3 p-5">
            {report ? <h2 className={`text-2xl font-bold tracking-tight ${VERDICT[report.verdict].style}`}>{VERDICT[report.verdict].title}</h2> : <h2 className="text-xl font-bold tracking-tight">Can&apos;t tell yet</h2>}
            <p className="mt-2 leading-relaxed">{isPercent ? <>The boost makes it <strong>{formatAmerican(boosted)}</strong>. </> : null}If it wins, you get <strong>{money(profitOnWin(boosted, stake) - profitOnWin(u, stake))}</strong> more than usual.{" "}
              {!report ? <>It has to win more than {pct(1 / americanToDecimal(boosted), 1)} of the time to be worth it. Add the other side&apos;s odds to see how likely it is.</>
                : report.verdict === "even" ? "On average, a bet like this comes out about even."
                : worth > 0 ? <>On average, a {money(stake)} bet like this gains about <strong>{money(worth)}</strong>. It can still lose.</>
                : <>Even boosted, a {money(stake)} bet like this loses about <strong>{money(-worth)}</strong> on average.</>}</p>
            {report ? (
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-raised p-3"><dt className="text-muted">Fair win chance</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{pct(report.fair, 1)}</dd></div>
                <div className="rounded-lg bg-raised p-3"><dt className="text-muted">Needs to break even</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{pct(report.needs, 1)}</dd></div>
              </dl>
            ) : null}
            {report && hedge && x !== null && Math.min(hedge.ifWin, hedge.ifLose) > 0 ? (
              <>
                <p className="mt-4 leading-relaxed">Betting <strong>{money(hedge.stake)}</strong> on the other side at {formatAmerican(x)} would leave you about <strong>{money(Math.min(hedge.ifWin, hedge.ifLose))}</strong> ahead either way.</p>
                <Risks />
              </>
            ) : null}
          </div>
        ) : <Waiting>Your answer shows here once you fill in the odds before and after the boost.</Waiting>}
      </div>
    </>
  );
}

function HedgeBet() {
  const [amount, setAmount] = useState("");
  const [odds, setOdds] = useState("");
  const [other, setOther] = useState("");
  const [stake, o, x] = [readMoney(amount), parseOdds(odds), parseOdds(other)];
  const isReady = stake !== null && o !== null && x !== null;
  const win = isReady ? profitOnWin(o, stake) : 0;
  const even = isReady ? evenHedge(win, -stake, x) : null;
  const cover = isReady ? coverHedge(win, stake, x) : null;
  const kept = even ? Math.min(even.ifWin, even.ifLose) : 0;
  return (
    <>
      <div className="card grid gap-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="What you bet ($)" value={amount} onChange={setAmount} error={stake === null ? MONEY_ERROR : null} placeholder="20" numeric />
          <Field label="The odds you got" value={odds} onChange={setOdds} error={o === null ? ODDS_ERROR : null} placeholder="+300" />
          <div className="col-span-2"><Field label="Other side's odds now" value={other} onChange={setOther} error={x === null ? ODDS_ERROR : null} placeholder="-150" /></div>
        </div>
        <p className="text-xs leading-relaxed text-muted">For a parlay with one pick left, use the whole parlay&apos;s bet and odds, then the other side of that last pick.</p>
      </div>
      <div aria-live="polite">
        {even && x !== null ? (
          <>
            <div className="card mt-3 p-5">
              <h2 className={`text-2xl font-bold tracking-tight ${kept > 0 ? "text-gain" : kept < 0 ? "text-loss" : ""}`}>{kept > 0 ? `About ${money(kept)} ahead either way` : kept < 0 ? `About ${money(-kept)} behind either way` : "Break even either way"}</h2>
              <p className="mt-2 leading-relaxed">Bet <strong>{money(even.stake)}</strong> on the other side at {formatAmerican(x)}.{kept < 0 ? " At these odds, hedging locks in that loss instead of risking the whole bet." : ""}</p>
              <Outcomes hedge={even} first="If your bet wins" second="If the other side wins" />
            </div>
            {cover ? (
              <div className="card mt-3 p-5">
                <h2 className="font-semibold">Or just cover your bet</h2>
                <p className="mt-2 leading-relaxed">Bet <strong>{money(cover.stake)}</strong> on the other side. You get your money back if your bet loses, and keep more if it wins.</p>
                <Outcomes hedge={cover} first="If your bet wins" second="If the other side wins" />
              </div>
            ) : null}
            <Risks />
            <p className="mt-3 text-sm leading-relaxed text-muted">Hedging swaps a bigger possible win for less risk. It usually costs a little on average, because both sportsbooks take a cut. The two bets must cover every result, so a different line leaves a gap.</p>
          </>
        ) : <Waiting>Your options show here once you fill in all three.</Waiting>}
      </div>
    </>
  );
}
