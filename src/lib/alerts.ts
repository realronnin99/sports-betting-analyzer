import { isRecordId } from "./proven";
import { readBooks } from "./books";
import { formatAmerican } from "./odds";
import type { Quote } from "./slip-check";
import { MAX_WATCHES, readWatch, type Watch } from "./watches";
import { MAX_FRIENDS } from "./friends";
import { BET_MARKETS, LEAGUE_IDS, type Bet, type BetLeg } from "./types";

/** An open bet as it's sent for alerts, to learn its result. Never the stake, odds or sportsbook. */
export type AlertPick = Pick<Bet, "id" | "league" | "event" | "market" | "selection" | "placedAt" | "startsAt" | "legs">;

/** The address a browser gives a site for sending it notifications. */
export interface PushAddress {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface AlertRequest {
  address: PushAddress;
  picks: AlertPick[];
  friends: string[];
  /** Their own proven record, when they want reminders to lock picks. */
  record?: string;
  /** Prices they're waiting for. */
  watches?: Watch[];
  /** The sportsbooks those prices should be at, or none for any. */
  books?: string[];
}

export interface AlertMessage {
  title: string;
  body: string;
  /** Page to open when it's tapped. */
  url: string;
  /** A newer notification with the same tag replaces the older one. */
  tag: string;
}

export const MAX_ALERT_PICKS = 60;

/** Only the browsers' own notification services, so this server can't be made to call anyone else. */
const SERVICES = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

function isPushEndpoint(x: unknown): x is string {
  if (typeof x !== "string" || x.length > 1_000 || !URL.canParse(x)) return false;
  const url = new URL(x);
  return url.protocol === "https:" && !url.port && !url.username && SERVICES.some((s) => s.test(url.hostname));
}

const isText = (x: unknown, max = 120): x is string => typeof x === "string" && x.length <= max;
/** Both keys have a fixed size, so their text does too. */
const isKey = (x: unknown, length: number): x is string => typeof x === "string" && /^[\w-]+$/.test(x) && x.length === length;
const isDate = (x: unknown): x is string => isText(x, 40) && !Number.isNaN(Date.parse(x));

function readPick(x: unknown): AlertPick | null {
  const p = (typeof x === "object" && x !== null ? x : {}) as Partial<Record<keyof Bet, unknown>>;
  const [league, market] = [LEAGUE_IDS.find((l) => l === p.league), BET_MARKETS.find((m) => m === p.market)];
  if (!league || !market || !isText(p.id, 64) || !p.id || !isText(p.event) || !isText(p.selection) || !isDate(p.placedAt) || (p.startsAt !== undefined && !isDate(p.startsAt))) return null;
  let legs: BetLeg[] | undefined;
  if (p.legs !== undefined) {
    if (!Array.isArray(p.legs) || p.legs.length > 25) return null;
    legs = p.legs.flatMap((raw: unknown): BetLeg[] => {
      const l = (typeof raw === "object" && raw !== null ? raw : {}) as Partial<Record<keyof BetLeg, unknown>>;
      const [legLeague, legMarket] = [LEAGUE_IDS.find((v) => v === l.league), BET_MARKETS.find((m) => m === l.market)];
      const result = (["pending", "won", "lost", "push"] as const).find((r) => r === l.result);
      return legLeague && legMarket && result && isText(l.event) && isText(l.selection) ? [{ league: legLeague, market: legMarket, event: l.event, selection: l.selection, result }] : [];
    });
    if (legs.length !== p.legs.length) return null;
  }
  return { id: p.id, league, market, event: p.event, selection: p.selection, placedAt: p.placedAt, ...(p.startsAt ? { startsAt: p.startsAt } : {}), ...(legs ? { legs } : {}) };
}

export function readAddress(x: unknown): PushAddress | null {
  const a = x as PushAddress | null;
  const isGood = typeof a === "object" && a !== null && isPushEndpoint(a.endpoint) && typeof a.keys === "object" && a.keys !== null && isKey(a.keys.p256dh, 87) && isKey(a.keys.auth, 22);
  return isGood ? { endpoint: a.endpoint, keys: { p256dh: a.keys.p256dh, auth: a.keys.auth } } : null;
}

export function readAlertRequest(x: unknown): AlertRequest | null {
  const r = (typeof x === "object" && x !== null ? x : {}) as { address?: unknown; picks?: unknown; friends?: unknown; record?: unknown; watches?: unknown; books?: unknown };
  const address = readAddress(r.address);
  if (!address || !Array.isArray(r.picks) || r.picks.length > MAX_ALERT_PICKS || !Array.isArray(r.friends) || r.friends.length > MAX_FRIENDS || !r.friends.every(isRecordId) || (r.record !== undefined && !isRecordId(r.record))) return null;
  const picks = r.picks.map(readPick);
  const [listed, named] = [r.watches ?? [], r.books ?? []];
  if (!Array.isArray(listed) || listed.length > MAX_WATCHES || !Array.isArray(named) || !named.every((b) => typeof b === "string")) return null;
  const watches = listed.map(readWatch);
  const books = readBooks(named.join("."));
  if (!picks.every((p) => p !== null) || !watches.every((w) => w !== null) || books.length !== named.length) return null;
  return { address, picks, friends: [...new Set(r.friends)], ...(r.record ? { record: r.record } : {}), ...(watches.length ? { watches, books } : {}) };
}

/** Newest first, so a long list keeps the bets that matter. Bets the person settles themselves are left out. */
export const toAlertPicks = (bets: Bet[]): AlertPick[] =>
  bets.filter((b) => b.result === "pending" && !b.fromSampleData && b.settledBy !== "you").sort((x, y) => y.placedAt.localeCompare(x.placedAt)).slice(0, MAX_ALERT_PICKS)
    .map(({ id, league, event, market, selection, placedAt, startsAt, legs }) => ({ id, league, event: event.slice(0, 120), market, selection: selection.slice(0, 120), placedAt, ...(startsAt ? { startsAt } : {}), ...(legs ? { legs } : {}) }));

const WORD = { won: "Won", lost: "Lost", push: "Push" } as const;

export function resultMessage(settled: Bet[]): AlertMessage {
  const count = (r: Bet["result"]) => settled.filter((b) => b.result === r).length;
  const [first] = settled;
  const common = { url: "/bets", tag: "results" };
  if (settled.length === 1) return { title: `${WORD[first.result as keyof typeof WORD]}: ${first.selection}`, body: first.event, ...common };
  const parts = (["won", "lost", "push"] as const).flatMap((r) => (count(r) ? [`${count(r)} ${r === "push" ? "pushed" : r}`] : []));
  return { title: `${settled.length} bets settled`, body: parts.join(", "), ...common };
}

export const lockMessage = (id: string, name: string, pick: Bet): AlertMessage => ({ title: `${name} locked a pick`, body: `${pick.selection}${pick.market === "Moneyline" ? " to win" : ""}, ${pick.event}`, url: "/friends", tag: `friend-${id}` });

export const remindMessage = (picks: Pick<Bet, "selection" | "event">[]): AlertMessage =>
  ({ title: picks.length === 1 ? `Not locked yet: ${picks[0].selection}` : `${picks.length} picks aren't locked yet`, body: picks.length === 1 ? `${picks[0].event} starts soon.` : "Their games start soon.", url: "/bets#proven", tag: "lock" });

/** `body` names the first when several arrive together. */
export function priceMessage(hits: { watch: Watch; best: Quote }[]): AlertMessage {
  const [{ watch, best }] = hits;
  const first = `${watch.selection}${watch.market === "Moneyline" ? " to win" : ""}`;
  const where = `${formatAmerican(best.odds)} at ${best.book}`;
  const common = { url: "/alerts", tag: "prices" };
  return hits.length === 1
    ? { title: `${first} is now ${formatAmerican(best.odds)}`, body: `At ${best.book}, ${watch.event}. You wanted ${formatAmerican(watch.target)} or better. Check it before you bet.`, ...common }
    : { title: `${hits.length} prices you're watching are in`, body: `${first} is ${where}. Tap to see them all.`, ...common };
}

export const HELLO: AlertMessage = { title: "Alerts are on", body: "You'll hear when a bet settles, a friend locks a pick or a price you're watching comes in.", url: "/bets", tag: "hello" };
