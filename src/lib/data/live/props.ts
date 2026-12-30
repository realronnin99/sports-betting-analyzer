import { unstable_cache } from "next/cache";
import type { Game, LeagueId, PropMarket, Team } from "../../types";
import { leagueCode, mapProps, matchGame, statKind, statLabel, toBookOdds, type PropsSnapshot } from "./props-api";
import { shortName } from "./teams";

/**
 * Real player props from SportsGameOdds.
 *
 * The free plan allows 2,500 "objects" a month, one per game downloaded. Each
 * league is downloaded at most once a day, on the first visit that needs it,
 * and only for games starting soon. The mapped result is cached rather than the
 * raw response, which can be too large for the host's cache.
 */
const HOURS_AHEAD: Record<LeagueId, number> = { nfl: 120, nba: 30, mlb: 30, nhl: 30, ncaaf: 30, ncaab: 30 };
/** College basketball has 100+ games on busy days, which would use up the month. */
const MAX_GAMES: Record<LeagueId, number> = { nfl: 20, nba: 20, mlb: 20, nhl: 20, ncaaf: 60, ncaab: 25 };

const DAY_SECONDS = 86_400;
/** Days start at 17:00 UTC, noon Eastern in winter, when most props are posted. */
const WINDOW_OFFSET = 17 * 3600;
export const propsWindow = (now: Date) => String(Math.floor((now.getTime() / 1000 - WINDOW_OFFSET) / DAY_SECONDS));

async function request(league: LeagueId, key: string, query: Record<string, string>) {
  try {
    const response = await fetch(`https://api.sportsgameodds.com/v2/events?${new URLSearchParams(query)}`, {
      headers: { "x-api-key": key },
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    if (response.ok) return { status: response.status, body: (await response.json()) as unknown, reason: "" };
    const failure = (await response.json().catch(() => null)) as { error?: unknown } | null;
    // The vendor explains refusals here. Shown to people, so never let it carry the key.
    const reason = typeof failure?.error === "string" ? failure.error.replaceAll(key, "[key]").slice(0, 200) : "";
    return { status: response.status, body: null, reason };
  } catch (cause) {
    throw new Error(`SportsGameOdds could not be read for ${league} (${cause instanceof Error ? cause.name : "unknown"})`);
  }
}

async function download(league: LeagueId): Promise<PropsSnapshot> {
  const key = process.env.SPORTSGAMEODDS_API_KEY?.trim();
  if (!key) throw new Error("SPORTSGAMEODDS_API_KEY is not set");
  const now = new Date();
  // Few filters on purpose: the vendor refuses some combinations. Books are filtered in mapProps.
  const simplest = { leagueID: leagueCode(league), oddsAvailable: "true", limit: String(MAX_GAMES[league]) };
  let result = await request(league, key, {
    ...simplest,
    startsAfter: now.toISOString(),
    startsBefore: new Date(now.getTime() + HOURS_AHEAD[league] * 3_600_000).toISOString(),
  });
  if (result.status === 400) {
    console.error(`SportsGameOdds refused the dated request for ${league}: ${result.reason || "no reason given"}`);
    result = await request(league, key, { ...simplest, limit: String(Math.min(MAX_GAMES[league], 25)) });
  }
  if (result.status !== 200) {
    throw new Error(`SportsGameOdds answered ${result.status} for ${league}${result.reason ? `: ${result.reason}` : ""}`);
  }
  const data = (result.body as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) throw new Error(`SportsGameOdds sent an unexpected response for ${league}`);
  return mapProps(data, now);
}

/** The window is part of the key, so a new day waits for fresh props instead of showing old ones. */
const cached = unstable_cache((league: LeagueId, window: string) => { void window; return download(league); }, ["player-props-v1"], { revalidate: DAY_SECONDS });

export async function loadProps(league: LeagueId): Promise<PropsSnapshot> {
  const now = new Date();
  const today = await cached(league, propsWindow(now));
  // An empty response costs nothing, so look again hourly until something is posted.
  return today.downloaded ? today : cached(league, `hour-${Math.floor(now.getTime() / 3_600_000)}`);
}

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
    }];
  });
}
