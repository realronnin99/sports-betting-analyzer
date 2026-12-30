import type { BetDraft } from "./bet-link";
import { isLeg } from "./bets";
import { parseLeague } from "./leagues";
import { isValidAmerican } from "./odds";
import type { SlipResult } from "./slip";
import { BET_MARKETS, type Bet, type BetLeg } from "./types";

export type SharedBet = BetDraft & { legs?: BetLeg[] };

/** Links longer than this get cut off by some messaging apps. */
const MAX_LEGS = 20;
const MAX_CODE = 8_000;

const encode = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const decode = (code: string) => new TextDecoder().decode(Uint8Array.from(atob(code.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)));

/**
 * The whole bet travels in the part of the link after "#", which browsers never
 * send to a website. The sender's stake, result and notes are left out.
 */
export function shareHref(bet: SharedBet, page: "/tail" | "/check" = "/tail"): string | null {
  if (bet.legs && bet.legs.length > MAX_LEGS) return null;
  const legs = bet.legs?.map((l) => [l.league, l.market, l.selection, l.event]);
  return `${page}#${encode(JSON.stringify([1, bet.league, bet.market, bet.event, bet.selection, bet.book, bet.odds, bet.startsAt ?? "", bet.fromSampleData ? 1 : 0, ...(legs ? [legs] : [])]))}`;
}

/** Links can be made or changed by anyone, so nothing in them is trusted. */
export function parseShared(hash: string): SharedBet | null {
  const code = hash.replace(/^#/, "");
  if (!code || code.length > MAX_CODE) return null;
  let x: unknown;
  try {
    x = JSON.parse(decode(code));
  } catch {
    return null;
  }
  if (!Array.isArray(x) || x[0] !== 1) return null;
  const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 120) : "");
  const [, id, kind, event, selection, book, odds, starts, sample, picks] = x as unknown[];
  const league = typeof id === "string" ? parseLeague(id) : undefined;
  const market = BET_MARKETS.find((m) => m === kind);
  if (!league || !market || typeof odds !== "number" || !isValidAmerican(odds) || !text(selection)) return null;
  let legs: BetLeg[] | undefined;
  if (picks !== undefined) {
    if (market !== "Parlay" || !Array.isArray(picks) || !picks.length || picks.length > MAX_LEGS) return null;
    const read = picks.map((p: unknown) => (Array.isArray(p) ? { league: p[0], market: p[1], selection: text(p[2]), event: text(p[3]), result: "pending" } : null));
    if (!read.every(isLeg)) return null;
    legs = read;
  }
  const startsAt = text(starts);
  return {
    league, market, event: text(event), selection: text(selection), book: text(book), odds, legs,
    startsAt: startsAt && !Number.isNaN(Date.parse(startsAt)) ? startsAt : undefined, fromSampleData: sample === 1 ? true : undefined,
  };
}

/** Finds a shared bet in a pasted message, for people whose links open outside their Home Screen app. */
export function findShared(message: string): SlipResult | null {
  const code = message.match(/\/tail#([\w-]+)/)?.[1];
  const bet = code ? parseShared(code) : null;
  if (!bet || bet.fromSampleData) return null;
  return { league: bet.league, market: bet.market, event: bet.event, selection: bet.selection, book: bet.book, odds: bet.odds, legs: bet.legs, missing: ["stake"], notes: [] };
}

/** Still worth sending: open, and its game hasn't started. */
export const canTail = (bet: Bet, now: number) => bet.result === "pending" && !(bet.startsAt && Date.parse(bet.startsAt) <= now);
