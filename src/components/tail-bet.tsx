"use client";

import Link from "next/link";
import { Check, Scale } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { saveBet, useBets } from "@/lib/bet-store";
import { APP_NAME } from "@/lib/brand";
import { isInstalled, isPhone } from "@/lib/device";
import { pct } from "@/lib/format";
import { formatAmerican, impliedProbability } from "@/lib/odds";
import { shareHref, type SharedBet } from "@/lib/shared-bet";
import { useSharedBet } from "@/lib/use-shared-bet";
import { BetForm } from "./bet-form";
import { LocalTime } from "./local-time";
import { Empty, LeagueTag, Loading } from "./ui";

/** Shows the bet carried in the page's link and adds it to this person's own bets. */
export function TailBet() {
  const shared = useSharedBet();
  if (!shared) return <Loading />;
  if (!shared.bet) return <Empty title="This link doesn't have a bet in it">Part of it may have been cut off. Ask your friend to send it again.</Empty>;
  return <SharedCard key={shared.code} bet={shared.bet} />;
}

const nothing = () => () => {};

function SharedCard({ bet }: { bet: SharedBet }) {
  const bets = useBets();
  const inBrowser = useSyncExternalStore(nothing, () => isPhone() && !isInstalled(), () => false);
  const [now] = useState(() => Date.now());
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState(false);
  const picks = bet.legs ?? [bet];
  const hasStarted = Boolean(bet.startsAt && Date.parse(bet.startsAt) <= now);
  // Slip Check compares real prices for upcoming games, one pick at a time.
  const check = !hasStarted && !bet.fromSampleData && bet.market !== "Other" && (bet.market !== "Parlay" || (bet.legs?.length ?? 0) > 1) ? shareHref(bet, "/check") : null;
  return (
    <div className="mx-auto max-w-2xl">
      <section className="card p-5" aria-labelledby="shared-title">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="shared-title" className="text-2xl font-bold tracking-tight break-words">{bet.selection}</h2>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
              {bet.legs ? null : <LeagueTag league={bet.league} />}{bet.event ? <span className="break-words">{bet.event}</span> : null}<span>{bet.market}</span>{bet.startsAt ? <LocalTime iso={bet.startsAt} /> : null}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-2xl font-bold tabular-nums text-accent">{formatAmerican(bet.odds)}</p>
            {bet.book ? <p className="mt-1 max-w-28 text-xs break-words text-muted">{bet.book}</p> : null}
          </div>
        </div>
        {bet.legs ? (
          <ul aria-label="Picks" className="mt-4 grid gap-3 border-l-2 border-line pl-3">
            {picks.map((p, i) => <li key={i} className="text-sm break-words">{p.selection}<span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted"><LeagueTag league={p.league} />{p.event}</span></li>)}
          </ul>
        ) : null}
        <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-muted">
          At this price it has to win {pct(impliedProbability(bet.odds), 1)} of the time just to break even. The price may have changed since it was sent.
        </p>
      </section>
      {bet.fromSampleData ? <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">This is a practice bet. Its price is simulated, not real.</p> : null}
      {hasStarted ? <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">This game has already started, so the price is probably gone. Add it only if you placed it.</p> : null}
      {saved ? (
        <div role="status" className="card mt-3 p-4">
          <p className="flex items-center gap-2 font-medium text-accent"><Check className="size-5" aria-hidden="true" />Added to your bets</p>
          <Link href="/bets" className="btn btn-primary mt-3 w-full">See my bets</Link>
        </div>
      ) : (
        <div className="mt-3 grid gap-3">
          {check ? <Link href={check} className="btn btn-primary"><Scale className="size-4" aria-hidden="true" />Check the price first</Link> : null}
          <button type="button" className={check ? "btn" : "btn btn-primary"} disabled={!bets} onClick={() => setAdding(true)}>I placed it, track it</button>
        </div>
      )}
      <p className="mt-4 text-sm leading-relaxed text-muted">
        {APP_NAME} never places bets. You&apos;d place it at your own sportsbook, then add it here with your own stake.
        {inBrowser && !saved ? ` If you use ${APP_NAME} from your Home Screen, copy your friend's message and paste it under Scan slip there instead, so it lands with your other bets.` : ""}
      </p>
      {adding ? (
        <BetForm initial={bet} onClose={() => setAdding(false)} onSave={(b) => {
          if (!saveBet(b)) return "This browser refused to save the bet. Private browsing or full storage can cause this.";
          setAdding(false);
          setSaved(true);
          return null;
        }} />
      ) : null}
    </div>
  );
}
