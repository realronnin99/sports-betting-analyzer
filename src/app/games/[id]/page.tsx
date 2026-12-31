import { FollowButton } from "@/components/follow-button";
import { teamRef } from "@/lib/follows";
import { ChevronDown, ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BarChart } from "@/components/bar-chart";
import { InjuryReportCard } from "@/components/injury-report";
import { PriceTools } from "@/components/price-tools";
import { LinePicker } from "@/components/line-picker";
import { LocalTime } from "@/components/local-time";
import { PriceAge } from "@/components/price-age";
import { PricesDue } from "@/components/prices-due";
import { MovesNote } from "@/components/price-move";
import { OddsNote, OddsTable } from "@/components/odds-table";
import { GameTabs } from "@/components/game-tabs";
import { PlayerPropList } from "@/components/player-props";
import { matchupTint, TeamBadge, WinBar } from "@/components/team";
import { LeagueTag, Loading, Probability, RangeBar, Section } from "@/components/ui";
import { canProve } from "@/lib/data/proven";
import { getMyBooks } from "@/lib/data/my-books";
import { getRequestProvider } from "@/lib/data/request";
import { chance, pct, shortDate, signed } from "@/lib/format";
import { LEAGUES } from "@/lib/leagues";
import { concerns, injuryOf } from "@/lib/injuries";
import { isFight, matchup, matchupName } from "@/lib/matchup";
import { gameLineOptions, usualLine } from "@/lib/lines";
import { compare, consensus, gameMarket, MARKET_KEYS } from "@/lib/market";
import { homeCover, overTotal, projectDetail, teamForm } from "@/lib/model/game";
import { chanceMove } from "@/lib/moves";
import { formatLine } from "@/lib/odds";
import { toPropRow } from "@/lib/prop-row";
import { withMoreBooks } from "@/lib/more-books";
import { teamColors } from "@/lib/team-colors";
import type { BetMarket, TeamGameLog } from "@/lib/types";

export async function generateMetadata({ params }: PageProps<"/games/[id]">): Promise<Metadata> {
  const detail = await (await getRequestProvider()).getGame((await params).id);
  return { title: detail ? matchupName(detail.game) : "Game not found" };
}

const marginBars = (log: TeamGameLog[]) =>
  [...log].reverse().map((g) => ({
    label: g.opponent,
    value: g.pointsFor - g.pointsAgainst,
    detail: `${shortDate(g.date)} ${g.isHome ? "vs" : "at"} ${g.opponent}, ${g.pointsFor}–${g.pointsAgainst}`,
  }));

async function Matchup({ params }: { params: PageProps<"/games/[id]">["params"] }) {
  const provider = await getRequestProvider();
  const { id } = await params;
  const listed = await provider.getGame(id);
  const mine = await getMyBooks();
  if (!listed) notFound();
  const { game, previous, homeLog, awayLog } = listed;
  const { home, away, league } = game;
  const info = LEAGUES[league];
  const [awayColors, homeColors] = [teamColors(away), teamColors(home)];
  // A props outage shouldn't take the game page down with it.
  const props = await provider.listProps({ league, gameId: id }).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : "Props request failed");
    return [];
  });
  const lines = isFight(game) ? null : (await provider.gameLines?.(league).catch(() => null))?.get(id);
  const detail = withMoreBooks(listed, lines);
  const { odds } = detail;
  // Undefined when this game can't have one, null when it couldn't be loaded.
  const injuries = league === "nfl" && provider.injuries ? await provider.injuries(game).then((r) => r ?? undefined, (e: unknown) => {
    console.error(e instanceof Error ? e.message : "Injury report failed");
    return null;
  }) : undefined;
  const projection = projectDetail(detail);
  const market = {
    moneyline: consensus(gameMarket(odds, "moneyline")),
    spread: consensus(gameMarket(odds, "spread")),
    total: consensus(gameMarket(odds, "total")),
  };
  const change = chanceMove(odds, previous);
  // Only some books were listed both times, so their change is applied to the chance shown here.
  const moved = change && market.moneyline && { now: market.moneyline.a, was: Math.min(0.99, Math.max(0.01, market.moneyline.a - (change.now - change.was))) };
  // Told from the side of the team that gained.
  const gainer = moved && (moved.now > moved.was ? { abbr: home.abbr, ...moved } : { abbr: away.abbr, was: 1 - moved.was, now: 1 - moved.now });
  const event = matchup(game);
  const fight = isFight(game);
  const forms = [{ team: away, form: teamForm(awayLog), log: awayLog }, { team: home, form: teamForm(homeLog), log: homeLog }];

  const comparisons = projection
    ? [
        market.moneyline && { label: `${home.abbr} to win`, gap: compare(projection.homeWin, market.moneyline.a) },
        market.spread?.line !== undefined && { label: `${home.abbr} ${formatLine(market.spread.line)}`, gap: compare(homeCover(projection, market.spread.line), market.spread.a) },
        market.total?.line !== undefined && { label: `Over ${market.total.line}`, gap: compare(overTotal(projection, market.total.line), market.total.a) },
      ].filter((c) => c !== null && c !== false && c !== undefined)
    : [];

  const extent = projection
    ? Math.ceil(Math.max(Math.abs(projection.margin.range.lo), Math.abs(projection.margin.range.hi), Math.abs(market.spread?.line ?? 0)) * 1.1)
    : 0;
  const marginText = (x: number) => (Math.abs(x) < 0.05 ? "even" : `${x > 0 ? home.abbr : away.abbr} by ${Math.abs(x).toFixed(1)}`);

  const header = (
      <header className="enter">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted"><LeagueTag league={league} /><LocalTime iso={game.startsAt} /></div>
        <div className="mt-4 flex gap-2"><TeamBadge abbr={away.abbr} colors={awayColors} large /><TeamBadge abbr={home.abbr} colors={homeColors} large /></div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{away.name} <span className="font-normal text-muted">{fight ? "vs" : "at"}</span> {home.name}</h1>
        {detail.isPossible ? <p className="mt-2 text-sm text-warn">Only happens if both teams advance.</p> : null}
        {fight ? null : <div className="mt-3 flex flex-wrap gap-2"><FollowButton team={teamRef(away)} name={away.name} label={away.abbr} /><FollowButton team={teamRef(home)} name={home.name} label={home.abbr} /></div>}
        {market.moneyline ? (
          <div className="card mt-4 p-4" style={matchupTint(awayColors, homeColors)}>
            <div className="mb-2 flex items-end justify-between gap-3 text-sm"><span><strong className="block text-2xl font-semibold tabular-nums">{pct(1 - market.moneyline.a)}</strong>{away.abbr}</span><span className="text-center text-xs text-muted">Chance to win</span><span className="text-right"><strong className="block text-2xl font-semibold tabular-nums">{pct(market.moneyline.a)}</strong>{home.abbr}</span></div>
            <WinBar away={{ name: away.name, colors: awayColors }} home={{ name: home.name, colors: homeColors }} homeChance={market.moneyline.a} />
            <p className="mt-3 text-xs text-muted">{fight ? "Worked out from sportsbooks' prices to win." : "Winning the game outright, not covering the spread. Worked out from sportsbooks' prices."}</p>
            {gainer ? <p className="mt-2 text-sm text-muted">Prices moved toward <strong className="text-ink">{gainer.abbr}</strong> since the last check, from {pct(gainer.was)} to {pct(gainer.now)}.</p> : null}
          </div>
        ) : null}
      </header>
  );
  const gamePanel = (
    <>
      {fight ? null : <Section title="Projection" note={projection ? `Based on each team's last ${projection.sampleSize} games. It doesn't know about injuries, weather, rest or opponent strength.` : undefined}>
        {projection ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card grid content-start gap-6 p-4 sm:p-5">
              <div className="grid grid-cols-2 gap-4">
                {[{ t: away, s: projection.awayScore }, { t: home, s: projection.homeScore }].map(({ t, s }) => (
                  <div key={t.id}>
                    <p className="text-sm text-muted">{t.abbr} average projection</p>
                    <p className="mt-0.5 text-3xl font-semibold">{s.toFixed(1)}</p>
                  </div>
                ))}
              </div>
              <div>
                <p className="mb-1 text-sm">Margin: <strong>{marginText(projection.margin.mean)}</strong></p>
                <RangeBar label="Projected margin" range={projection.margin.range} point={projection.margin.mean} min={-extent} max={extent} format={marginText}
                  marker={market.spread?.line !== undefined ? { value: -market.spread.line, label: "Market line" } : undefined} />
              </div>
              <div>
                <p className="mb-1 text-sm">Total {info.scoreUnit}: <strong>{projection.total.mean.toFixed(1)}</strong></p>
                <RangeBar label="Projected total" range={{ lo: Math.max(0, projection.total.range.lo), hi: projection.total.range.hi }} point={projection.total.mean}
                  min={Math.max(0, projection.total.range.lo * 0.9)} max={projection.total.range.hi * 1.06} format={(x) => x.toFixed(1)}
                  marker={market.total?.line !== undefined ? { value: market.total.line, label: "Market line" } : undefined} />
              </div>
            </div>
            <div className="card grid content-start gap-5 p-4 sm:p-5">
              <h3 className="text-sm font-medium">Model probability vs market</h3>
              {comparisons.map(({ label, gap }) => (
                <div key={label}>
                  <div className="mb-1 flex flex-wrap justify-between gap-x-3 text-sm">
                    <span>{label}: <strong><Probability value={gap.model} /></strong></span>
                    <span className="text-muted">{signed(gap.diff * 100, 1)} pts</span>
                  </div>
                  <RangeBar label={label} range={gap.model} point={gap.model.p} min={0} max={1} format={chance} marker={{ value: gap.market, label: "Market" }} />
                  <p className="mt-1 text-xs text-muted">{gap.withinUncertainty ? "Market is inside the model's range: no clear disagreement." : "Market is outside the model's range. Check what the model may be missing."}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="card p-5 text-sm text-muted">No projection yet: this needs at least 3 recent results for each team.</p>
        )}
      </Section>}

      {injuries === undefined ? null : <InjuryReportCard game={game} report={injuries} />}

      <Section title="Sportsbook odds">
        {previous ? <MovesNote /> : null}
        {odds.length ? <PriceAge at={detail.pricesAt} more={detail.more} className="mb-3" /> : null}
        {odds.length ? null : <p className="card p-5 text-sm text-muted"><PricesDue at={detail.pricesDue} /></p>}
        <div className="grid gap-4">
          {(fight ? (["moneyline"] as const) : MARKET_KEYS).map((key) => {
            const title: BetMarket = key === "moneyline" ? "Moneyline" : key === "spread" ? "Spread" : "Total";
            const options = key === "moneyline" ? [] : gameLineOptions(odds, key, lines);
            const usual = key === "moneyline" ? null : usualLine(odds, key, lines);
            const quotes = gameMarket(odds, key);
            // To save its allowance, the main feed sometimes leaves out spreads and totals that the other one has.
            const onlyLines = !quotes.length && usual !== null;
            if (!odds.length && !onlyLines) return null;
            const picker = usual !== null && (onlyLines || options.length > 1) ? (
              <>
                <LinePicker isBare options={options} usual={usual} subject={key === "spread" ? { kind: "spread", home: home.abbr, away: away.abbr } : { kind: "total" }} league={league} event={event} startsAt={game.startsAt} isSimulated={provider.info.isSimulated} mine={mine} />
                {/* These come from another feed, so they can be older or newer than the prices above. */}
                <PriceAge at={lines?.at} className="px-4 pb-4 sm:px-5" />
              </>
            ) : null;
            return (
              <div key={key} className="card overflow-hidden">
                <h3 className="px-3 pt-3 text-sm font-medium">{key === "spread" ? info.spreadLabel : title}</h3>
                {onlyLines ? <div className="pt-3">{picker}</div> : <OddsTable quotes={quotes} before={gameMarket(previous ?? [], key)} market={key} betMarket={title} league={league} event={event} startsAt={game.startsAt} isSimulated={provider.info.isSimulated} mine={mine}
                  order={key === "total" ? "ab" : "ba"}
                  sides={key === "total" ? { a: "Over", b: "Under" } : { a: home.abbr, b: away.abbr }}
                  selection={(side, line) => key === "total" ? `${side === "a" ? "Over" : "Under"} ${line}` : `${side === "a" ? home.abbr : away.abbr}${line !== undefined ? ` ${formatLine(line)}` : ""}`} />}
                {picker && !onlyLines ? (
                  <details className="group border-t border-line">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">Move the line<ChevronDown className="size-5 text-muted transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
                    {picker}
                  </details>
                ) : null}
              </div>
            );
          })}
        </div>
        {odds.length ? <OddsNote mine={mine} /> : null}
      </Section>

      {homeLog.length && awayLog.length ? <Section title="Recent form" note="Past results against the spread or total describe what happened. They rarely predict what comes next.">
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line"><th scope="col" className="th">Last {Math.max(homeLog.length, awayLog.length)} games</th>{forms.map((f) => <th scope="col" key={f.team.id} className="th text-right">{f.team.abbr}</th>)}</tr>
            </thead>
            <tbody>
              {[
                { label: "Record", get: (f: ReturnType<typeof teamForm>) => `${f.wins}-${f.losses}${f.ties ? `-${f.ties}` : ""}` },
                { label: `Average ${info.scoreUnit} scored`, get: (f: ReturnType<typeof teamForm>) => f.scored.toFixed(1) },
                { label: `Average ${info.scoreUnit} allowed`, get: (f: ReturnType<typeof teamForm>) => f.allowed.toFixed(1) },
                { label: "Against the spread (W-L-push)", get: (f: ReturnType<typeof teamForm>) => `${f.ats.w}-${f.ats.l}-${f.ats.p}` },
                { label: "Totals (over-under-push)", get: (f: ReturnType<typeof teamForm>) => `${f.overs.o}-${f.overs.u}-${f.overs.p}` },
              ].map((row) => (
                <tr key={row.label} className="border-b border-line last:border-0">
                  <th scope="row" className="td text-left font-normal text-muted">{row.label}</th>
                  {forms.map((f) => <td key={f.team.id} className="td text-right font-medium tabular-nums">{row.get(f.form)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {forms.map((f) => (
            <div key={f.team.id} className="card p-4">
              <h3 className="mb-2 text-sm font-medium">{f.team.name}: margin by game, oldest to newest</h3>
              <BarChart title={`${f.team.name} margin by game`} valueLabel="margin" bars={marginBars(f.log)} />
            </div>
          ))}
        </div>
      </Section> : null}

    </>
  );
  const players = new Set(props.map((p) => p.player.id)).size;
  return (
    <>
      {header}
      {odds.length || players ? <PriceTools canAlert={canProve()} className="mt-5" /> : null}
      {players ? <GameTabs game={gamePanel} count={players} playersFirst={!odds.length} players={<PlayerPropList rows={props.map((p) => ({ ...toPropRow(p, true, mine), injury: concerns([injuryOf(injuries, p.player.team?.abbr, p.player.name)].filter((i) => i !== null))[0] }))} startsAt={game.startsAt} isSimulated={provider.info.isSimulated} mine={mine} />} /> : gamePanel}
    </>
  );
}

export default function GamePage({ params }: PageProps<"/games/[id]">) {
  return (
    <>
      <Link href="/games" className="-mt-2 mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink"><ChevronLeft className="size-4" aria-hidden="true" />Games</Link>
      <Suspense fallback={<Loading />}><Matchup params={params} /></Suspense>
    </>
  );
}
