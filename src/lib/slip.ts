import { teamsIn } from "./data/live/teams";
import { decimalToAmerican, isValidAmerican, profitOnWin } from "./odds";
import type { BetMarket, BetResult, LeagueId } from "./types";

/**
 * Reads a bet from text copied out of a sportsbook screenshot. Layouts vary and
 * copied text is messy, so this only fills in the form: a person always checks
 * it before saving. Anything uncertain is left out and listed in `missing`.
 * Runs entirely in the browser.
 */
export interface SlipResult {
  league?: LeagueId;
  market?: BetMarket;
  event?: string;
  selection?: string;
  book?: string;
  odds?: number;
  stake?: number;
  result?: BetResult;
  missing: string[];
  notes: string[];
}

const BOOKS: [RegExp, string][] = [
  [/draft\s?kings|\bDK\d{8,}/i, "DraftKings"], [/fan\s?duel/i, "FanDuel"], [/bet\s?mgm/i, "BetMGM"], [/caesars/i, "Caesars"],
  [/espn\s?bet/i, "ESPN BET"], [/fanatics/i, "Fanatics"], [/bet\s?rivers/i, "BetRivers"], [/bet365/i, "bet365"], [/hard rock/i, "Hard Rock Bet"],
];
const LEAGUE_WORDS: [RegExp, LeagueId][] = [
  [/\b(ncaaf|cfb|college football|ncaa football)\b/i, "ncaaf"], [/\b(ncaab|ncaam|cbb|college basketball|ncaa basketball)\b/i, "ncaab"],
  [/\bnfl\b/i, "nfl"], [/\bnba\b/i, "nba"], [/\bmlb\b/i, "mlb"], [/\bnhl\b/i, "nhl"],
];
const PROP = /\b(passing|rushing|receiving|receptions|rebounds|assists|strikeouts|home runs?|hits|total bases|touchdowns?|tds?|threes|3-?pointers|three pointers|shots on goal|saves|goal\s?scorer|player)\b|(?<!total )\bpoints\b/i;
const ODDS = /(?<![\w.,$])[+-]\s?\d{3,6}(?![\d.,]\d|\w)/g;
const SAME_AS_LINE = /^(moneyline|money line|spread|point spread|run line|puck line|total|total points|total runs|total goals|game lines?)( \(.*\))?$/i;
const PART = /\b(1st|2nd|3rd|4th|first|second|third|fourth) (half|quarter|period|\d* ?innings?)\b|\bteam total\b/i;
const STATUS = /^(won|win|winner|lost|loss|open|pending|live|settled|push|pushed|void|voided|cashed out)[.!]?$/i;
const NOISE = [
  STATUS, SAME_AS_LINE,
  // The app's own tab bar
  /^((all|open|live|settled|won|lost)( |$)){2,}/i,
  /\b(wager|stake|risk|payout|to pay|to win|paid|returns?|cash(ed)? ?out|bet id|placed|bonus bet|free bet|my bets|bet slip|receipt|share|profit boost|final score|responsibly|gambl)/i,
  /\bDK\d{6,}/i, /\$\s?\d/, /^(nfl|nba|mlb|nhl|ncaa\w?|cfb|cbb|college (foot|basket)ball)$/i,
  /^(draft\s?kings|fan\s?duel|bet\s?mgm|caesars|espn\s?bet|fanatics)( sportsbook)?$/i,
  /^(straight|single|sgpx?|same game parlay)\b/i, /\bparlay\b/i, /^\d+ (picks?|legs?)\b/i,
  // Dates, times and bare numbers such as scores
  /\b\d{1,2}:\d{2}\b/, /^(mon|tue|wed|thu|fri|sat|sun|today|tomorrow)\w*\b.*\d/i, /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d/i, /^[\d\s.:/-]+$/,
];

/** Pairs "Wager" and payout labels with amounts, in reading order, since copied columns can put labels first. */
function readMoney(text: string) {
  const waiting: string[] = [];
  const found: Record<string, number> = {};
  let wagers = 0;
  const token = /\b(total wager|wager|total stake|stake|risk|bet amount)\b|\b(to win)\b|\b(total payout|potential payout|payout|to pay|to return|total return|returns?|paid)\b|\$\s?([\d,]+(?:\.\d{1,2})?)/gi;
  for (const m of text.replace(/cash(ed)? ?out:?\s*\$\s?[\d,.]+/gi, "").matchAll(token)) {
    if (m[4]) {
      const label = waiting.shift();
      if (label && !(label in found)) found[label] = Number(m[4].replaceAll(",", ""));
    } else {
      if (m[1]) wagers++;
      waiting.push(m[1] ? "stake" : m[2] ? "profit" : "payout");
    }
  }
  return { ...found, wagers } as { stake?: number; profit?: number; payout?: number; wagers: number };
}

export function parseSlip(raw: string): SlipResult {
  const text = raw.slice(0, 5000).replace(/[−–—]/g, "-").replace(/\u00a0/g, " ").replace(/ (?:[©®]|\(@\)|\(a\)) /gi, " @ ");
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^[•·*✓✔✗✕\s]+/, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const out: SlipResult = { missing: [], notes: [] };

  out.book = BOOKS.find(([re]) => re.test(text))?.[1];

  const { stake, profit, payout, wagers } = readMoney(text);
  if (stake) out.stake = stake;
  const win = profit ?? (payout && stake && payout > stake ? payout - stake : undefined);

  const parlay = /\bparlay\b|\bsgpx?\b/i.test(text);
  const prices = [...text.matchAll(ODDS)].map((m) => Number(m[0].replace(/\s/g, ""))).filter(isValidAmerican);
  // A payout tells the ticket's own price apart from its legs' and from a price before a boost.
  const agrees = (o: number) => win !== undefined && stake !== undefined && Math.abs(profitOnWin(o, stake) - win) <= Math.max(0.02, win * 0.01);
  const fromPayout = win && stake ? Math.round(decimalToAmerican(1 + win / stake)) : undefined;
  out.odds = prices.find(agrees) ?? (parlay || !prices.length ? fromPayout : undefined) ?? prices[0];
  if (out.odds !== undefined && win && !agrees(out.odds)) out.notes.push("The odds and payout don't match, so check the odds.");

  const statuses = lines.filter((l) => STATUS.test(l)).map((l) => l.toLowerCase());
  const has = (re: RegExp) => statuses.some((s) => re.test(s));
  const first = statuses[0] ?? "";
  if (/^(open|pending|live)/.test(first)) out.result = "pending";
  else if (parlay && has(/^los/)) out.result = "lost";
  else if (/^w/.test(first)) out.result = "won";
  else if (/^los/.test(first) || payout === 0) out.result = "lost";
  else if (/^(push|void)/.test(first)) out.result = "push";

  // The game: "BUF Bills @ KC Chiefs", or "at" when both sides are teams we know.
  const games = lines.flatMap((line) => {
    const clean = line.replace(/[,|·•-]?\s*\b((mon|tue|wed|thu|fri|sat|sun|today|tomorrow|jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.? \d.*|((mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?|today|tomorrow)\b.*|\d{1,2}:\d{2}.*)$/i, "").replace(/\s*[|·•,-]\s*$/, "").trim();
    const m = /^(.+?) (@|vs?\.?|at) (.+)$/i.exec(clean);
    if (!m || (/^at$/i.test(m[2]) && !(teamsIn(m[1]).length && teamsIn(m[3]).length))) return [];
    return [{ line, event: clean.replace(/ (at) /i, " @ ") }];
  });
  const events = [...new Set(games.map((g) => g.event))];
  if (events.length) out.event = events.length === 1 ? events[0].slice(0, 120) : `${events.length} games`;

  const named = [...new Set(LEAGUE_WORDS.filter(([re]) => re.test(text)).map(([, l]) => l))];
  if (named.length === 1) out.league = named[0];
  else {
    // City rivals share names across leagues, so take a league only when it clearly leads.
    const votes = new Map<LeagueId, number>();
    for (const league of (events.length ? events : lines).flatMap((l) => teamsIn(l))) votes.set(league, (votes.get(league) ?? 0) + 1);
    const ranked = [...votes].sort((a, b) => b[1] - a[1]);
    if (ranked.length && ranked[0][1] !== ranked[1]?.[1]) out.league = ranked[0][0];
  }

  const other = lines.filter((l) => !games.some((g) => g.line === l));
  const strip = (l: string) => l.replace(ODDS, "").replace(/\s+/g, " ").replace(/[\s:|-]+$/, "").trim();
  const picks = [...new Set(other.map(strip).filter((l) => /[a-z]/i.test(l) && !NOISE.some((re) => re.test(l))))];
  const body = other.join("\n");
  if (parlay) out.market = "Parlay";
  else if (PROP.test(body)) out.market = "Player prop";
  else if (/\bmoney ?line\b/i.test(body)) out.market = "Moneyline";
  else if (/\b(spread|run line|puck line)\b/i.test(body)) out.market = "Spread";
  else if (/\btotal\b/i.test(body) || /^(over|under)\b/im.test(body)) out.market = "Total";
  else if (picks.some((p) => /[+-]\d{1,2}(\.5)?$/.test(p))) out.market = "Spread";

  if (parlay) {
    const legs = /\b(\d+)[ -]*(pick|leg|team)/i.exec(text)?.[1];
    out.selection = `${legs ? `${legs}-leg parlay` : "Parlay"}${picks.length ? `: ${picks.join(", ")}` : ""}`;
  } else if (picks.length) {
    // Props name the statistic on its own line: "Josh Allen Over 249.5" / "Passing Yards O/U"
    const stat = out.market === "Player prop" && !PROP.test(picks[0]) ? picks.slice(1).find((p) => PROP.test(p)) : undefined;
    out.selection = stat ? `${picks[0]}, ${stat}` : picks[0];
  }
  // "1st Half Spread" is a different bet from the full game's.
  const part = parlay ? undefined : other.map(strip).find((l) => PART.test(l));
  if (part && out.selection && !out.selection.includes(part)) out.selection = `${out.selection} (${part})`;
  if (out.selection && out.selection.length > 120) out.selection = `${out.selection.slice(0, 119)}…`;

  if (wagers > 1) out.notes.push("This looks like more than one bet. Paste them one at a time.");
  if (/cashed out/i.test(text)) out.notes.push("This bet looks cashed out, which the tracker can't record exactly.");
  if (/\b(bonus|free) bet\b/i.test(text)) out.notes.push("This looks like a bonus bet. If it lost, the tracker would count the stake as your own money.");
  const names = { league: "league", market: "bet type", event: "game", selection: "selection", odds: "odds", stake: "stake" } as const;
  for (const key of Object.keys(names) as (keyof typeof names)[]) if (out[key] === undefined) out.missing.push(names[key]);
  return out;
}
