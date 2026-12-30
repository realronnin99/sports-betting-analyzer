import { APP_NAME } from "@/lib/brand";
import { Check, Lock, Minus, Clock, X } from "lucide-react";
import { betProfit } from "@/lib/bets";
import { pct, signed } from "@/lib/format";
import { formatAmerican } from "@/lib/odds";
import type { ProvenRecord } from "@/lib/proven";
import type { Bet } from "@/lib/types";
import { isUngraded, summarizeRecord } from "@/lib/value";
import { isOpen } from "@/lib/friends";
import { FollowFriend } from "./follow-friend";
import { TailButton } from "./tail-button";
import { LocalTime } from "./local-time";
import { Empty, LeagueTag, MoreLink, Stat } from "./ui";

const RESULT = {
  won: { label: "Won", icon: Check, style: "text-gain" },
  lost: { label: "Lost", icon: X, style: "text-loss" },
  push: { label: "Push", icon: Minus, style: "text-muted" },
} as const;

function early(pick: Bet): string {
  const minutes = Math.floor((Date.parse(pick.startsAt!) - Date.parse(pick.placedAt)) / 60_000);
  const [n, unit] = minutes < 60 ? [Math.max(1, minutes), "minute"] : minutes < 2880 ? [Math.floor(minutes / 60), "hour"] : [Math.floor(minutes / 1440), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} before the start`;
}

export function ProvenView({ id, record, now }: { id: string; record: ProvenRecord; now: number }) {
  const s = summarizeRecord(record.picks, now);
  const decided = s.won + s.lost;
  const picks = [...record.picks].sort((x, y) => (y.startsAt ?? "").localeCompare(x.startsAt ?? ""));
  return (
    <>
      <header className="enter mb-5">
        <p className="flex items-center gap-1.5 text-sm font-medium text-accent"><Lock className="size-4" aria-hidden="true" />Proven record</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight break-words">{record.name}</h1>
        <p className="mt-1.5 text-sm text-muted">Since <LocalTime iso={record.createdAt} /></p>
        <FollowFriend friend={{ id, name: record.name }} />
      </header>
      {picks.length ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Record" value={`${s.won}-${s.lost}${s.push ? `-${s.push}` : ""}`} detail={[`${s.waiting} waiting`, s.ungraded ? `${s.ungraded} not graded` : ""].filter(Boolean).join(", ")} />
            <Stat label="Units" value={signed(s.profit, 2)} tone={s.profit > 0 ? "gain" : s.profit < 0 ? "loss" : undefined} detail="Every pick counts as 1 unit" />
            <Stat label="Return" value={s.roi === null ? "–" : signed(s.roi * 100, 1, "%")} detail="Profit per unit bet" />
            <Stat label="Win rate" value={s.winRate === null ? "–" : pct(s.winRate, 1)} detail={s.breakEven === null ? "No results yet" : `Needs ${pct(s.breakEven, 1)} to break even`} />
          </div>
          <p className="mt-3 text-sm text-muted">{decided < 200 ? `${decided ? `With ${decided} ${decided === 1 ? "result" : "results"}, this is mostly luck so far. ` : ""}It takes several hundred picks to tell skill from chance.` : "Past results don't predict the next pick."}</p>
          <h2 className="mt-8 mb-3 text-lg font-semibold">Every locked pick</h2>
          <ul className="card divide-y divide-line overflow-hidden">
            {picks.map((p) => {
              const { label, icon: Icon, style } = p.result !== "pending" ? RESULT[p.result] : { label: isUngraded(p, now) ? "Not graded" : "Waiting", icon: Clock, style: "text-muted" };
              return (
                <li key={p.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium break-words">{p.selection}{p.market === "Moneyline" ? " to win" : ""} <span className="tabular-nums">{formatAmerican(p.odds)}</span></p>
                    <p className="mt-1 text-xs leading-relaxed text-muted"><LeagueTag league={p.league} /> {p.event} · <LocalTime iso={p.startsAt!} /></p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted"><Lock className="size-3 shrink-0" aria-hidden="true" />Locked {early(p)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`flex items-center justify-end gap-1 text-sm font-medium ${style}`}><Icon className="size-4" aria-hidden="true" />{label}</p>
                    {p.result === "pending" ? null : <p className="mt-0.5 text-sm text-muted tabular-nums">{signed(betProfit(p), 2)}</p>}
                  </div>
                  </div>
                  {isOpen(p, now) ? <div className="mt-3 flex justify-end"><TailButton pick={p} /></div> : null}
                </li>
              );
            })}
          </ul>
        </>
      ) : <Empty title="No picks locked yet">They appear here as soon as they&apos;re locked in.</Empty>}
      <section className="card mt-6 p-4 text-sm leading-relaxed">
        <h2 className="font-semibold">Why you can trust it</h2>
        <ul className="mt-2 grid list-disc gap-1.5 pl-5 text-muted">
          <li>Each pick was locked before its game started, by {APP_NAME}&apos;s own clock.</li>
          <li>Its odds were checked against real sportsbooks.</li>
          <li>Nobody can edit or remove a single pick, and results come from final scores.</li>
        </ul>
        <h2 className="mt-4 font-semibold">What it can&apos;t show</h2>
        <p className="mt-2 text-muted">It holds only the picks {record.name} chose to lock, not every bet they made. Someone could also keep several records and share the best one.</p>
        <MoreLink href="/bets">Start your own</MoreLink>
      </section>
    </>
  );
}
