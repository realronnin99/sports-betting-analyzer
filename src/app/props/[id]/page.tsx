import { injuryLabel, injuryOf } from "@/lib/injuries";
import { matchup } from "@/lib/matchup";
import { PAUSED } from "@/lib/data/live/history";
import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BooksLink } from "@/components/book-picker";
import { BarChart } from "@/components/bar-chart";
import { InjurySource, injuryTone } from "@/components/injury-report";
import { ParlaySwitch } from "@/components/parlay-bar";
import { PriceAlertSwitch } from "@/components/price-alert";
import { LinePicker } from "@/components/line-picker";
import { LocalTime } from "@/components/local-time";
import { OddsNote, OddsTable } from "@/components/odds-table";
import { TeamBadge } from "@/components/team";
import { LeagueTag, Loading, Probability, RangeBar, Section } from "@/components/ui";
import { PendingLink } from "@/components/pending-link";
import { canProve } from "@/lib/data/proven";
import { getMyBooks } from "@/lib/data/my-books";
import { getRequestProvider } from "@/lib/data/request";
import { chance, shortDate } from "@/lib/format";
import { lineOptions } from "@/lib/lines";
import { compare, consensus, propMarket } from "@/lib/market";
import { hitRates, projectProp } from "@/lib/model/prop";
import { teamColors } from "@/lib/team-colors";

export async function generateMetadata({ params }: PageProps<"/props/[id]">): Promise<Metadata> {
  const prop = await (await getRequestProvider()).getProp(decodeURIComponent((await params).id));
  return { title: prop ? `${prop.player.name} ${prop.stat.toLowerCase()}` : "Prop not found" };
}

async function Prop({ params, searchParams }: Pick<PageProps<"/props/[id]">, "params" | "searchParams">) {
  const provider = await getRequestProvider();
  const prop = await provider.getProp(decodeURIComponent((await params).id));
  if (!prop) notFound();
  const mine = await getMyBooks();
  const { player, game, stat, kind } = prop;
  let { log } = prop;
  let historyNote = "";
  const canLoadHistory = !log.length && Boolean(provider.playerLog);
  const wantsHistory = canLoadHistory && (await searchParams).history === "1";
  if (wantsHistory) {
    try {
      log = (await provider.playerLog?.(prop.id)) ?? [];
      if (!log.length) historyNote = "No recent games were found for this statistic.";
    } catch (e) {
      const reason = e instanceof Error ? e.message : "History request failed";
      console.error(reason);
      historyNote = reason === PAUSED ? reason : "Recent games couldn't be loaded right now. Try again in a few minutes.";
    }
  }
  const quotes = propMarket(prop.odds);
  const market = consensus(quotes);
  const line = market?.line;
  const lines = lineOptions(prop);
  const projection = projectProp(kind, log);
  const gap = projection && market && line !== undefined ? compare(projection.over(line), market.a) : null;
  const hasGamePage = (await provider.getGame(game.id)) !== null;
  const updated = await provider.propsUpdatedAt?.(game.league);
  // The game page says when this fails. Here it's extra, so it just stays out.
  const report = await provider.injuries?.(game).catch(() => null);
  const injury = injuryOf(report, player.team?.abbr, player.name);
  const versus = matchup(game);
  const digits = kind === "count" ? 0 : 1;

  return (
    <>
      <header className="enter">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted"><LeagueTag league={game.league} /><LocalTime iso={game.startsAt} /></div>
        <div className="mt-3 flex items-center gap-3">{player.team ? <TeamBadge abbr={player.team.abbr} colors={teamColors(player.team)} large /> : null}<h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{player.name} <span className="font-normal text-muted">{stat.toLowerCase()}</span></h1></div>
        <p className="mt-3 text-sm text-muted">
          {[player.position, player.team?.name].filter(Boolean).join(", ")}{provider.info.isSimulated ? " (fictional player)" : ""}{player.team ? " · " : ""}
          {hasGamePage ? <Link href={`/games/${game.id}?tab=players`} className="text-accent hover:underline">{versus}</Link> : versus}
        </p>
      </header>

      {injury ? <p className="card mt-4 px-4 py-3 text-sm"><span className={`font-medium ${injuryTone(injury)}`}>{injuryLabel(injury)}{injury.reason ? ` (${injury.reason.toLowerCase()})` : ""}</span> <span className="text-muted">on this week&apos;s injury report{report?.updatedAt ? <>, as of <LocalTime iso={report.updatedAt} /></> : null}. Check for late news before betting. <InjurySource />.</span></p> : null}
      {updated ? <p className="mt-2 text-sm text-muted">Player prices as of <LocalTime iso={updated} />. Lines move often, so confirm with the sportsbook.</p> : null}

      <div className="mt-4 flex flex-wrap gap-2"><BooksLink /><ParlaySwitch />{canProve() ? <PriceAlertSwitch /> : null}</div>
      {line !== undefined && lines.length > 1 ? (
        <Section title="Move the line" note="Tap plus or minus to see what books pay at each number. Tap a price to add it to your bets.">
          <LinePicker options={lines} usual={line} subject={{ kind: "prop", player: player.name, stat }} recent={log.slice(0, 10).map((g) => g.value)} league={game.league} event={versus} startsAt={game.startsAt} isSimulated={provider.info.isSimulated} mine={mine} />
        </Section>
      ) : null}

      {canLoadHistory && !log.length ? (
        <Section title="Recent games">
          <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
            <p className="max-w-md text-sm break-words text-muted">{historyNote || `See how often ${player.name} went over this line lately, with a simple projection.`}</p>
            {wantsHistory ? null : <PendingLink href={`/props/${encodeURIComponent(prop.id)}?history=1`}>Show recent games</PendingLink>}
          </div>
        </Section>
      ) : null}

      {log.length ? <Section title="Projection" note="A recency-weighted average of past games. It doesn't adjust for opponent, injuries or playing time.">
        {projection ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card p-4 sm:p-5">
              <p className="text-sm text-muted">Projected average</p>
              <p className="mb-4 mt-0.5 text-3xl font-semibold">{projection.mean.toFixed(1)}</p>
              <RangeBar label={`Projected ${stat.toLowerCase()}`} range={projection.range} point={projection.mean} min={0} max={Math.max(projection.range.hi, line ?? 0) * 1.15} format={(x) => x.toFixed(Number.isInteger(x) ? 0 : 1)}
                marker={line !== undefined ? { value: line, label: "Market line" } : undefined} />
              <p className="mt-3 text-xs text-muted">In about 8 of 10 games, the model expects {projection.range.lo.toFixed(digits)} to {projection.range.hi.toFixed(digits)}.</p>
            </div>
            {gap && line !== undefined ? (
              <div className="card p-4 sm:p-5">
                <p className="text-sm text-muted">Chance of over {line}</p>
                <p className="mb-4 mt-0.5 text-3xl font-semibold"><Probability value={gap.model} /></p>
                <RangeBar label={`Over ${line}`} range={gap.model} point={gap.model.p} min={0} max={1} format={chance} marker={{ value: gap.market, label: "Market" }} />
                <p className="mt-3 text-xs text-muted">{gap.withinUncertainty ? "Market is inside the model's range: no clear disagreement." : "Market is outside the model's range. Check what the model may be missing."}</p>
              </div>
            ) : null}
          </div>
        ) : <p className="card p-5 text-sm text-muted">Not enough games to make a projection.</p>}
      </Section> : null}

      {log.length ? <Section title={`Last ${log.length} games`} note={line !== undefined ? `Oldest to newest. Green bars went over ${line}.` : "Oldest to newest."}>
        <div className="card p-4">
          <BarChart title={`${player.name} ${stat.toLowerCase()} by game`} valueLabel={stat.toLowerCase()}
            reference={line !== undefined ? { value: line, label: `Line ${line}` } : undefined}
            bars={[...log].reverse().map((g) => ({ label: g.opponent, value: g.value, detail: `${shortDate(g.date)} ${g.isHome ? "vs" : "at"} ${g.opponent}` }))} />
        </div>
        {line !== undefined ? (
          <>
            <div className="card mt-4 overflow-x-auto">
              <table className="w-full">
                <thead><tr className="border-b border-line">
                  <th scope="col" className="th">Games</th><th scope="col" className="th text-right">Average</th><th scope="col" className="th text-right">Over {line}</th><th scope="col" className="th text-right">Hit rate (80% range)</th>
                </tr></thead>
                <tbody>
                  {hitRates({ ...prop, log }, line).map((h) => (
                    <tr key={h.label} className="border-b border-line last:border-0">
                      <th scope="row" className="td text-left font-medium">{h.label}</th>
                      <td className="td text-right tabular-nums">{h.average.toFixed(1)}</td>
                      <td className="td text-right tabular-nums">{h.overs} of {h.games - h.pushes}</td>
                      <td className="td text-right">{h.rate === null ? "–" : <Probability value={{ p: h.rate, lo: h.lo, hi: h.hi }} counted />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted">A few games say little: the ranges show how uncertain each hit rate is. Books set the line knowing all of this.</p>
          </>
        ) : null}
      </Section> : null}

      <Section title="Sportsbook odds">
        <div className="card overflow-hidden">
          <OddsTable quotes={quotes} market="total" betMarket="Player prop" sides={{ a: "Over", b: "Under" }} league={game.league} event={versus} startsAt={game.startsAt} isSimulated={provider.info.isSimulated} mine={mine}
            selection={(side, l) => `${player.name} ${side === "a" ? "over" : "under"} ${l} ${stat.toLowerCase()}`} />
        </div>
        <OddsNote mine={mine} />
      </Section>
    </>
  );
}

export default function PropPage({ params, searchParams }: PageProps<"/props/[id]">) {
  return (
    <>
      <Link href="/props" className="-mt-2 mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink"><ChevronLeft className="size-4" aria-hidden="true" />Player props</Link>
      <Suspense fallback={<Loading />}><Prop params={params} searchParams={searchParams} /></Suspense>
    </>
  );
}
