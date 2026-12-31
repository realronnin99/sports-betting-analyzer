import type { Game, GameLines, LeagueId, PropMarket, Team } from "../../types";
import { leagueCode, mapProps, matchGame, statKind, statLabel, toAlts, toBookOdds, toGameLines, type PropsSnapshot } from "./props-api";
import { once, onceEverywhere } from "./once";
import { restAfterFailure } from "./rest";
import { eventsOrThrow, propsKey, requestEvents } from "./sgo";
import { shortName } from "./teams";
import { sharedCopy } from "./shared-copy";

/**
 * Real player props from SportsGameOdds.
 *
 * The free plan allows 2,500 "objects" a month, one per game downloaded. Each
 * league is downloaded at most once a day, on the first visit that needs it,
 * and only for games starting soon. The mapped result is cached rather than the
 * raw response, which can be too large for the host's cache.
 */
const HOURS_AHEAD: Record<LeagueId, number> = { nfl: 120, nba: 30, mlb: 30, nhl: 30, ncaaf: 30, ncaab: 30, wnba: 30, mma: 0 };
/** College basketball has 100+ games on busy days, which would use up the month. */
const MAX_GAMES: Record<LeagueId, number> = { nfl: 20, nba: 20, mlb: 20, nhl: 20, ncaaf: 60, ncaab: 15, wnba: 0, mma: 0 };

const DAY_SECONDS = 86_400;
/** Days start at 17:00 UTC, noon Eastern in winter, when most props are posted. */
const WINDOW_OFFSET = 17 * 3600;
export const propsWindow = (now: Date) => String(Math.floor((now.getTime() / 1000 - WINDOW_OFFSET) / DAY_SECONDS));

async function download(league: LeagueId): Promise<PropsSnapshot> {
  const key = propsKey();
  const now = new Date();
  // Few filters on purpose: the vendor refuses some combinations. Books are filtered in mapProps.
  const simplest = { leagueID: leagueCode(league), oddsAvailable: "true", limit: String(MAX_GAMES[league]) };
  const dated = {
    ...simplest,
    startsAfter: now.toISOString(),
    startsBefore: new Date(now.getTime() + HOURS_AHEAD[league] * 3_600_000).toISOString(),
  };
  // Other lines cost nothing extra but make a bigger download, so props must still load without them.
  let result = await requestEvents(league, key, { ...dated, includeAltLines: "true" }).catch((e: Error) => ({ status: 0, body: null, reason: e.message }));
  // A bad key (401) or a used-up limit (429) would only be refused again.
  if (![200, 401, 429].includes(result.status)) {
    console.error(`SportsGameOdds sent no other lines for ${league}: ${result.reason || "no reason given"}`);
    result = await requestEvents(league, key, dated);
  }
  if (result.status === 400) {
    console.error(`SportsGameOdds refused the dated request for ${league}: ${result.reason || "no reason given"}`);
    result = await requestEvents(league, key, { ...simplest, limit: String(Math.min(MAX_GAMES[league], 25)) });
  }
  return mapProps(eventsOrThrow(league, result), now);
}

/** The window is part of the key, so a new day waits for fresh props instead of showing old ones. */
const cached = sharedCopy("player-props-v3", DAY_SECONDS, (league: LeagueId, window: string) => { void window; return download(league); });

export const loadProps = async (league: LeagueId): Promise<PropsSnapshot> => !MAX_GAMES[league] ? { fetchedAt: new Date().toISOString(), downloaded: 0, events: [], props: [] } : once(`props ${league}`, () => restAfterFailure(`props ${league}`, () => loadToday(league)));

async function loadToday(league: LeagueId): Promise<PropsSnapshot> {
  const now = new Date();
  const load = (window: string) => onceEverywhere(`props ${league} ${window}`, () => cached(league, window));
  const today = await load(propsWindow(now));
  // Even an empty response counts as one game, so look again every 3 hours until something is posted.
  return today.downloaded ? today : load(`retry-${Math.floor(now.getTime() / 10_800_000)}`);
}

/** Spreads and totals besides the main ones, and more books' win prices, by the odds feed's game id. */
export const toLines = (snapshot: PropsSnapshot, games: Game[]): Map<string, GameLines> =>
  new Map(snapshot.events.flatMap((e) => { const game = e.spread || e.total || e.win ? matchGame(e, games) : null; return game ? [[game.id, toGameLines(e, snapshot.fetchedAt)] as const] : []; }));

/** Upcoming props, tied to the odds feed's games wherever the two agree. */
export function toMarkets(league: LeagueId, snapshot: PropsSnapshot, games: Game[], now: Date): PropMarket[] {
  const team = (name: string): Team => ({ id: `${league}-${name}`, league, name, abbr: shortName(league, name) });
  const resolved = snapshot.events.map((e): Game =>
    matchGame(e, games) ?? { id: `${league}_${e.id}`, league, startsAt: e.startsAt, home: team(e.home), away: team(e.away) },
  );
  return snapshot.props.flatMap((p): PropMarket[] => {
    const game = resolved[p.event];
    if (!game || Date.parse(game.startsAt) <= now.getTime()) return [];
    return [{
      // Readable and stable; "~" never appears in the vendor's ids.
      id: [league, snapshot.events[p.event].id, p.playerId, p.stat.replaceAll("+", ".")].join("~"),
      game,
      player: { id: p.playerId, name: p.player, position: "", team: p.side ? game[p.side] : undefined },
      stat: statLabel(p.stat),
      kind: statKind(p.stat),
      log: [],
      odds: toBookOdds(p.quotes),
      ...(p.alts ? { alts: toAlts(p.alts) } : {}),
    }];
  });
}
