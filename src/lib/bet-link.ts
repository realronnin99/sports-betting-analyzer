import { isValidAmerican } from "./odds";
import { parseLeague } from "./leagues";
import { BET_MARKETS, type Bet } from "./types";

export type BetDraft = Pick<Bet, "league" | "event" | "market" | "selection" | "book" | "odds" | "startsAt" | "fromSampleData">;

/** Link that opens the bet form with a price already filled in. */
export function trackHref(d: BetDraft): string {
  return `/bets?${new URLSearchParams({
    track: "1", league: d.league, event: d.event, market: d.market, selection: d.selection,
    book: d.book, odds: String(d.odds), ...(d.startsAt ? { starts: d.startsAt } : {}), ...(d.fromSampleData ? { sample: "1" } : {}),
  })}`;
}

export function parseDraft(q: { get(name: string): string | null }): BetDraft | null {
  if (q.get("track") !== "1") return null;
  const league = parseLeague(q.get("league"));
  const market = BET_MARKETS.find((m) => m === q.get("market"));
  const odds = Number(q.get("odds"));
  if (!league || !market || !isValidAmerican(odds)) return null;
  const text = (k: string) => (q.get(k) ?? "").slice(0, 120);
  const starts = q.get("starts");
  return { league, market, odds, startsAt: starts && !Number.isNaN(Date.parse(starts)) ? starts : undefined, event: text("event"), selection: text("selection"), book: text("book"), fromSampleData: q.get("sample") === "1" };
}
