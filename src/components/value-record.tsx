import { Check, Clock, Minus, X } from "lucide-react";
import { connection } from "next/server";
import { betProfit } from "@/lib/bets";
import { money, pct, signed } from "@/lib/format";
import { formatAmerican } from "@/lib/odds";
import { canKeepRecord, loadRecord } from "@/lib/data/pick-record";
import { isUngraded, RECORD_STAKE, summarizeClose, summarizeRecord, type RecordedPick } from "@/lib/value";
import { LocalTime } from "./local-time";
import { Empty, LeagueTag, MoreLink, Stat } from "./ui";

const tone = (x: number) => (x > 0 ? "text-gain" : x < 0 ? "text-loss" : "");
const wins = (s: { won: number; lost: number; push: number }) => `${s.won}-${s.lost}${s.push ? `-${s.push}` : ""}`;

/** The shared record in one line. Loading it also saves today's picks and grades earlier ones. */
export async function ValueRecordStrip() {
  await connection();
  const record = await loadRecord();
  if (!record) return null;
  const now = new Date().getTime();
  const s = summarizeRecord(record, now);
  const settled = s.won + s.lost + s.push;
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line bg-raised/40 px-4 py-1.5">
      <p className="text-sm text-muted">
        {settled ? (
          <>Record so far <span className="font-semibold text-ink tabular-nums">{wins(s)}</span>, <span className={`font-semibold tabular-nums ${tone(s.profit)}`}>{money(s.profit, true)}</span> at {money(RECORD_STAKE).replace(".00", "")} a pick</>
        ) : record.length ? "Picks are being tracked. Results appear the day after each game." : "Every pick shown here gets tracked, win or lose."}
      </p>
      <MoreLink href="/value">Full record</MoreLink>
    </div>
  );
}

const RESULT = {
  won: { label: "Won", icon: Check, style: "text-gain" },
  lost: { label: "Lost", icon: X, style: "text-loss" },
  push: { label: "Push", icon: Minus, style: "text-muted" },
} as const;

function Row({ pick, now }: { pick: RecordedPick; now: number }) {
  const { label, icon: Icon, style } = pick.result !== "pending" ? RESULT[pick.result] : { label: isUngraded(pick, now) ? "Not graded" : "Waiting", icon: Clock, style: "text-muted" };
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium">{pick.selection}{pick.market === "Moneyline" ? " to win" : ""} <span className="tabular-nums">{formatAmerican(pick.odds)}</span></p>
        <p className="mt-1 text-xs leading-relaxed text-muted"><LeagueTag league={pick.league} /> {pick.event} · {pick.book} · <LocalTime iso={pick.startsAt ?? pick.placedAt} /></p>
        {pick.close ? <p className="mt-0.5 text-xs text-muted">{pick.close.beat ? "Beat the closing price" : "Didn't beat the closing price"}{pick.close.edge === undefined ? "" : ` (${signed(pick.close.edge * 100, 1, "%")})`}</p> : null}
      </div>
      <div className="shrink-0 text-right">
        <p className={`flex items-center justify-end gap-1 text-sm font-medium ${style}`}><Icon className="size-4" aria-hidden="true" />{label}</p>
        {pick.result === "pending" ? null : <p className="mt-0.5 text-sm text-muted tabular-nums">{money(betProfit(pick), true)}</p>}
      </div>
    </li>
  );
}

export async function ValueHistory() {
  await connection();
  const record = await loadRecord();
  if (!record) return <Empty title="The record isn't available">{canKeepRecord() ? "It couldn't be loaded. Try again in a few minutes." : "It needs real prices, results and a database."}</Empty>;
  if (!record.length) return <Empty title="No picks yet">The first one is saved as soon as a price stands out. Results follow the day after each game.</Empty>;
  const now = new Date().getTime();
  const since = record.map((b) => b.placedAt).sort()[0];
  const s = summarizeRecord(record, now);
  const decided = s.won + s.lost;
  const close = summarizeClose(record);
  const shown = [...record].sort((x, y) => (y.startsAt ?? "").localeCompare(x.startsAt ?? ""));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Record" value={wins(s)} detail={[`${s.waiting} waiting`, s.ungraded ? `${s.ungraded} not graded` : ""].filter(Boolean).join(", ")} />
        <Stat label="Profit" value={money(s.profit, true)} tone={s.profit > 0 ? "gain" : s.profit < 0 ? "loss" : undefined} detail={`If you'd bet ${money(RECORD_STAKE)} on each`} />
        <Stat label="Return" value={s.roi === null ? "–" : signed(s.roi * 100, 1, "%")} detail="Profit per dollar bet" />
        <Stat label="Win rate" value={s.winRate === null ? "–" : pct(s.winRate, 1)} detail={s.breakEven === null ? "No results yet" : `Needs ${pct(s.breakEven, 1)} to break even`} />
      </div>
      <p className="mt-3 text-sm text-muted">{!decided ? "Results follow the day after each game." : decided < 200 ? `With ${decided} ${decided === 1 ? "result" : "results"}, this is mostly luck so far. It takes several hundred picks to tell skill from chance.` : "Past results don't predict the next pick."}</p>
      <section aria-label="Closing prices" className="card mt-4 p-4">
        <h2 className="text-sm text-muted">Did the picks hold up?</h2>
        <p className="mt-1 text-lg font-semibold">{close ? `Beat the closing price on ${close.beat} of ${close.picks} ${close.picks === 1 ? "pick" : "picks"}` : "No closing prices yet"}</p>
        <p className="mt-1 text-sm text-muted">
          {close && close.average !== null ? <>Average edge at closing <span className={`font-medium tabular-nums ${tone(close.average)}`}>{signed(close.average * 100, 1, "%")}</span>. </> : null}
          Prices just before a game are usually the most accurate. Picks that still beat them were likely good prices, win or lose.
        </p>
      </section>
      <div className="mt-8 mb-3">
        <h2 className="text-lg font-semibold">Every pick</h2>
        <p className="mt-0.5 text-sm text-muted">Since <LocalTime iso={since} /></p>
      </div>
      <ul className="card divide-y divide-line overflow-hidden">{shown.map((p) => <Row key={p.id} pick={p} now={now} />)}</ul>
    </>
  );
}
