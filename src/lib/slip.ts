import { proTeam, proTeams, teamsIn } from "./data/live/teams";
import { decimalToAmerican, formatAmerican, isValidAmerican, profitOnWin } from "./odds";
import type { BetLeg, BetMarket, BetResult, LeagueId } from "./types";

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
  /** A parlay's picks, when at least two could be told apart. */
  legs?: BetLeg[];
  missing: string[];
  notes: string[];
}

const BOOKS: [RegExp, string][] = [
  [/draft\s?kings|\bDK\d{8,}|\bDK social\b/i, "DraftKings"], [/fan\s?duel/i, "FanDuel"], [/bet\s?mgm/i, "BetMGM"], [/caesars/i, "Caesars"],
  [/espn\s?bet|the\s?score\s?bet/i, "theScore Bet"], [/fanatics/i, "Fanatics"], [/bet\s?rivers/i, "BetRivers"], [/bet365/i, "bet365"], [/hard rock/i, "Hard Rock Bet"], [/\btailgate\b/i, "Tailgate"],
];
const LEAGUE_WORDS: [RegExp, LeagueId][] = [
  [/\b(ncaaf|cfb|college football|ncaa football)\b/i, "ncaaf"], [/\b(ncaab|ncaam|cbb|college basketball|ncaa basketball)\b/i, "ncaab"],
  [/\bwnba\b/i, "wnba"], [/\b(ufc|mma)\b/i, "mma"],
  [/\b(nfl|pro football)\b/i, "nfl"], [/\b(nba|pro basketball)\b/i, "nba"], [/\b(mlb|pro baseball)\b/i, "mlb"], [/\b(nhl|pro hockey)\b/i, "nhl"],
];
const PROP = /\b(passing|rushing|receiving|receptions|rebounds|assists|strikeouts|home runs?|hits|total bases|touchdowns?|tds?|threes|3-?pointers|three pointers|shots on goal|saves|goal\s?scorer|player)\b|(?<!total )\bpoints\b/i;
const ODDS = /(?<![\w.,$])[+-]\s?\d{3,6}(?![\d.,]\d|\w)/g;
const SAME_AS_LINE = /^(moneyline|money line|spread|point spread|run line|puck line|total|total points|total runs|total goals|game lines?|fight winner|to win fight)( \(.*\))?$/i;
const PART = /\b(1st|2nd|3rd|4th|first|second|third|fourth) (half|quarter|period|\d* ?innings?)\b|\bteam total\b/i;
const STATUS = /^(won|win|winner|lost|loss|open|pending|live|settled|push|pushed|void|voided|cashed out)[.!]?$/i;
const NOISE = [
  STATUS, SAME_AS_LINE,
  // The app's own tab bar
  /^((all|open|live|settled|won|lost)( |$)){2,}/i,
  /\b(wager|stake|risk|payout|to pay|to win|paid|returns?|cash(ed)? ?out|bet id|placed|bonus bet|free bet|my bets|bet slip|receipt|share|profit boost|final score|responsibly|gambl)/i,
  /\bDK\d{6,}/i, /\$\s?\d/, /^ufc\b/i, /^(nfl|w?nba|mlb|nhl|ufc|mma|ncaa\w?|cfb|cbb|college (foot|basket)ball)$/i,
  /^(draft\s?kings|fan\s?duel|bet\s?mgm|caesars|espn\s?bet|the\s?score\s?bet|bet\s?rivers|bet365|fanatics)( sportsbook)?$/i,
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

const strip = (l: string) => l.replace(ODDS, "").replace(/\s+/g, " ").replace(/[\s:|-]+$/, "").trim();
const isPick = (l: string) => /[a-z]/i.test(l) && !NOISE.some((re) => re.test(l));

const majority = (leagues: LeagueId[]): LeagueId | undefined => {
  const votes = new Map<LeagueId, number>();
  for (const l of leagues) votes.set(l, (votes.get(l) ?? 0) + 1);
  const ranked = [...votes].sort((a, b) => b[1] - a[1]);
  return ranked.length && ranked[0][1] !== ranked[1]?.[1] ? ranked[0][0] : undefined;
};

/** Splits a parlay into picks. Slips name the game either above or below its picks. */
function readLegs(lines: string[], eventOf: Map<string, string>, fallback: LeagueId | undefined): BetLeg[] {
  const legs: { selection: string; label: string; event: string }[] = [];
  const firstEvent = lines.findIndex((l) => eventOf.has(l));
  const firstPick = lines.findIndex((l) => !eventOf.has(l) && isPick(strip(l)));
  const eventFirst = firstEvent >= 0 && firstEvent < firstPick;
  let event = "";
  for (const line of lines) {
    const game = eventOf.get(line);
    if (game) {
      if (eventFirst) event = game;
      else for (const leg of legs) leg.event ||= game;
      continue;
    }
    const text = strip(line);
    const last = legs.at(-1);
    if (last && PART.test(text) && !/\b(over|under)\b|[+-]\d/i.test(text)) last.selection += ` (${text})`;
    else if (last && !last.label && SAME_AS_LINE.test(text)) last.label = text;
    else if (!isPick(text)) continue;
    // "Josh Allen 250+", then "Passing Yards" on its own line
    else if (last && PROP.test(text) && !PROP.test(last.selection) && !/\d/.test(text) && !last.label) last.selection += `, ${text}`;
    else legs.push({ selection: text, label: "", event });
  }
  const only = new Set(eventOf.values()).size === 1 ? [...eventOf.values()][0] : "";
  return legs.map((leg): BetLeg => {
    const at = leg.event || only;
    const market: BetMarket = PROP.test(leg.selection) ? "Player prop"
      : /money|fight/i.test(leg.label) ? "Moneyline" : /spread|run line|puck line/i.test(leg.label) ? "Spread" : /total/i.test(leg.label) || /^(over|under)\b/i.test(leg.selection) ? "Total"
      : /[+-]\d{1,2}(\.5)?$/.test(leg.selection) ? "Spread" : "Moneyline";
    return { league: majority(teamsIn(at)) ?? fallback ?? "nfl", event: at.slice(0, 120), market, selection: leg.selection.slice(0, 120), result: "pending" };
  });
}

const NAMES = { league: "league", market: "bet type", event: "game", selection: "selection", odds: "odds", stake: "stake" } as const;
const listMissing = (out: SlipResult) => {
  for (const key of Object.keys(NAMES) as (keyof typeof NAMES)[]) if (out[key] === undefined) out.missing.push(NAMES[key]);
  return out;
};

/** "$37.17 @ -194 = $54.86", with room for symbols the reader drops */
const TAILGATE_PRICE = /\$\s?([\d,]+(?:\.\d{1,2})?)\s*(?:@|[©®]|\(@\))?\s*([+-]\s?\d{3,6})\s*(?:=|[^\s\w$]{1,3})?\s*(?:[^\s\w$]{1,3}\s*)?\$\s?([\d,]+(?:\.\d{1,2})?)/;
/** A bet in Tailgate's feed: "Bought $176 To Win $236", where the second amount is the whole payout */
const TAILGATE_POST = /\bbought \$\s?([\d,]+(?:\.\d{1,2})?) to win \$\s?([\d,]+(?:\.\d{1,2})?)/i;
export const isTailgate = (text: string) => /\b(open|closed|settled) position\b/i.test(text) || (TAILGATE_PRICE.test(text) && /buy more|cashout/i.test(text)) || /\bwhat cashing out pays\b/i.test(text) || TAILGATE_POST.test(text);

/** Full team names in the order they're first shown, such as "Ravens" and "Bengals" under their helmets. */
function namedTeams(league: LeagueId, text: string): string[] {
  const words = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const teams = proTeams().find((l) => l.league === league)?.teams ?? [];
  return teams.map((t) => ({ abbr: t.abbr, at: words.indexOf(` ${t.name.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `) })).filter((t) => t.at >= 0).sort((x, y) => x.at - y.at).map((t) => t.abbr);
}

const SPORTS: [RegExp, LeagueId][] = [
  [/\bcollege football\b/i, "ncaaf"], [/\bcollege basketball\b/i, "ncaab"], [/\b(pro football|nfl)\b/i, "nfl"], [/\bwnba\b/i, "wnba"], [/\b(pro basketball|nba)\b/i, "nba"],
  [/\b(pro baseball|mlb)\b/i, "mlb"], [/\b(pro hockey|nhl)\b/i, "nhl"], [/\b(ufc|mma)\b/i, "mma"],
];

/** Reads one post from Tailgate's feed: a sport, then each pick with its game underneath. */
function parseTailgatePost(text: string): SlipResult {
  const out: SlipResult = { book: "Tailgate", missing: [], notes: [] };
  const lines = text.split(/\r?\n/).map((l) => l.replace(/[®©]?@/g, "@").replace(/\s+/g, " ").trim()).filter(Boolean);
  const start = lines.findIndex((l) => TAILGATE_POST.test(l));
  const [stake, payout] = TAILGATE_POST.exec(lines[start])!.slice(1).map((x) => Number(x.replaceAll(",", "")));
  const heading = lines.slice(Math.max(0, start - 2), start).join(" ");
  const length = lines.slice(start + 1).findIndex((l) => /^(hide all|show all|tail this|cash balance|deposit|bought \$)/i.test(l));
  const body = lines.slice(start + 1, length < 0 ? undefined : start + 1 + length);
  if (stake > 0) out.stake = stake;
  if (payout > stake && stake > 0) {
    out.odds = Math.round(decimalToAmerican(payout / stake));
    if (Number.isInteger(stake) && Number.isInteger(payout)) out.notes.push("The slip rounds to whole dollars, so these odds are close but not exact.");
  }
  out.result = /\bwon\b/i.test(heading) ? "won" : /\blost\b/i.test(heading) ? "lost" : "pending";

  const legs: BetLeg[] = [];
  let league: LeagueId | undefined;
  let pick = "";
  for (const line of body) {
    const game = /^(.*[a-z].*?) @ (.+?)( [+-]?\d{3,6})?$/i.exec(line);
    if (game && pick) {
      const teams = [game[1], game[2]].map((t) => t.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.)]+$/g, ""));
      const said = pick.replace(/ ?(?<![\d.])[+-]?\d{3,6}$/, "").trim();
      // The reader turns a jersey or helmet into a few stray letters in front of the name.
      const team = teams.find((t) => said.toLowerCase().includes(t.toLowerCase()));
      const selection = (team ? said.slice(said.toLowerCase().indexOf(team.toLowerCase())) : said.replace(/^(?:[^A-Za-z0-9]+|\(?\w{1,2} )+(?=[A-Z])/, "")).replace(/ to win$/i, "");
      const market: BetMarket = PROP.test(selection) && !team ? "Player prop" : /^(over|under)\b/i.test(selection) ? "Total" : /[+-]\d{1,2}(\.5)?$/.test(selection) ? "Spread" : "Moneyline";
      const at = teams.join(" @ ");
      legs.push({ league: league ?? majority(teamsIn(at)) ?? "nfl", event: at.slice(0, 120), market, selection: selection.slice(0, 120), result: "pending" });
      pick = "";
      continue;
    }
    const sport = SPORTS.find(([re]) => re.test(line) && line.length < 28)?.[1];
    if (sport) league = sport;
    else if (/[a-z]{3}/i.test(line)) pick = pick ? `${pick} ${line}` : line;
  }
  const count = Number(/\b(\d+) (?:picks?|legs?)\b/i.exec(heading)?.[1] ?? 0);
  if (legs.length > 1 || count > 1) {
    out.market = "Parlay";
    out.league = legs[0]?.league ?? league;
    out.event = `${new Set(legs.map((l) => l.event)).size || count} games`;
    out.selection = `${count || legs.length}-leg parlay`;
    if (legs.length > 1) out.legs = legs;
    if (count && count !== legs.length) out.notes.push(`The slip says ${count} picks, but ${legs.length} ${legs.length === 1 ? "was" : "were"} found.`);
  } else if (legs.length) Object.assign(out, { league: legs[0].league, event: legs[0].event, market: legs[0].market, selection: legs[0].selection });
  return listMissing(out);
}

/** Tailgate shows a price as a sum and puts each team on its own side of the score. */
function parseTailgate(text: string, sparse: string): SlipResult {
  const out: SlipResult = { book: "Tailgate", missing: [], notes: [] };
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  out.league = LEAGUE_WORDS.find(([re]) => re.test(text))?.[1];

  const price = TAILGATE_PRICE.exec(text) ?? TAILGATE_PRICE.exec(sparse);
  if (price) {
    const amount = (s: string) => Number(s.replaceAll(",", ""));
    const shown = Number(price[2].replace(/\s/g, ""));
    let [stake, payout] = [amount(price[1]), amount(price[3])];
    if (isValidAmerican(shown)) {
      // Amounts always have cents, so a missing point is a misreading. Trust the repair only if the sum works.
      const fits = (s: number, p: number) => p > s && Math.abs(s + profitOnWin(shown, s) - p) <= p * 0.12;
      const options = [[stake, payout], [stake / 100, payout], [stake, payout / 100], [stake / 100, payout / 100]];
      const best = options.find(([s, p], i) => fits(s, p) && (!(i & 1) || !price[1].includes(".")) && (i < 2 || !price[3].includes(".")));
      if (best) {
        [stake, payout] = best;
        out.stake = stake;
        const real = Math.round(decimalToAmerican(payout / stake));
        // The payout already has fees taken out, so it gives the price that was really paid.
        const differs = Math.abs(stake + profitOnWin(shown, stake) - payout) > Math.max(0.02, payout * 0.005);
        out.odds = differs && isValidAmerican(real) ? real : shown;
        const rounded = !price[1].includes(".") && !price[3].includes(".");
        if (out.odds !== shown) out.notes.push(`The slip shows ${formatAmerican(shown)}, but its payout works out to ${formatAmerican(out.odds)}, probably because of fees. Your profit uses the payout.${rounded ? " The slip rounds to whole dollars, so this is close but not exact." : ""}`);
      } else out.odds = shown;
    }
  }

  // The pick sits between the position's heading and its price.
  const heading = lines.findIndex((l) => /\bposition\b/i.test(l));
  const until = lines.findIndex((l, i) => i > heading && /\$/.test(l));
  // Some layouts hide the heading from the reader. The pick is then the last words before the price.
  const before = (source: string[]) => {
    const at = price ? source.findLastIndex((l, i) => l.replace(/\s/g, "").includes(price[2].replace(/\s/g, "")) && /[a-z]{3}/i.test(source[i - 1] ?? "") && !/^odds\b/i.test(l)) : -1;
    return at > 0 ? source[at - 1] : "";
  };
  const pick = heading < 0 ? before(lines) : lines.slice(heading + 1, until < 0 ? undefined : until).map((l) => {
    // A round badge repeats the start of a name: "CAS Stephon Castle"
    const badge = /^([A-Z]{2,4}) (.+)$/.exec(l);
    return badge && badge[2].toLowerCase().split(" ").some((w) => w.startsWith(badge[1].toLowerCase())) ? badge[2] : l;
  }).filter((l) => /[a-z]{3}/i.test(l)).join(" ").trim();
  if (pick) {
    out.selection = pick.replace(/ to win$/i, "").slice(0, 120);
    out.market = PROP.test(pick) && /[a-z]{2,} .*\b(over|under)\b|\d\+/i.test(pick) ? "Player prop" : /^(over|under)\b/i.test(pick) ? "Total" : /[+-]\d{1,2}(\.5)?$/.test(pick) ? "Spread" : "Moneyline";
  }
  const status = /\b(open|won|lost)\b/i.exec(lines[heading] ?? "")?.[1].toLowerCase();
  if (!status && /\bwhat cashing out pays now\b/i.test(text)) out.result = "pending";
  if (status) out.result = status === "open" ? "pending" : (status as BetResult);

  if (out.league) {
    const league = out.league;
    const teams = (source: string) => {
      const header = /\b(?:pro|college) \w+\b([\s\S]*?)\b(?:open|closed|settled|won|lost) position/i.exec(source)?.[1] ?? "";
      return [...new Set((header.match(/\b[A-Z][A-Za-z]{1,3}\b/g) ?? []).map((w) => proTeam(league, w)).filter((t) => t !== null))];
    };
    const found = [teams(sparse), teams(text), [...new Set([...teams(sparse), ...teams(text)])]].find((t) => t.length === 2)
      ?? [namedTeams(league, text), namedTeams(league, sparse)].find((t) => t.length === 2);
    if (found) out.event = found.join(" @ ");
  }
  return listMissing(out);
}

/** Words on DraftKings' share screen that aren't part of the bet. */
const SHARE_SCREEN = /share your activity|your post ?is ?ready|shareable post|customize your post|adjusting audience|recipients see|hide stake|promo will be forfeited|save image|^share$/i;
const STAT = "(?:passing|rushing|receiving|receptions?|rebounds?|assists?|points|threes|3-?pointers|three pointers|strikeouts|home runs?|hits|total bases|touchdowns?|tds?|shots on goal|saves|steals|blocks|tackles|sacks|pts|reb|ast)\\b";
const TITLE = new RegExp(`^(.{3,40}?) (${STAT}.*?) O/U$`, "i");

/** DraftKings puts "Under 8.5 | -120   Open" above "Samaje Perine Rushing Attempts O/U". Joins them into one readable pick. */
function joinPicks(lines: string[]): string[] {
  const split = lines.flatMap((l) => {
    // The reader often takes the divider for a 1 or an l
    const clean = l.replace(/^((?:over|under) \d{1,3}(?:\.5)?) [|1lI!] (?=[+-]\d{3})/i, "$1 ");
    const end = /^((?:over|under) .*[+-]\d{3,6}) (open|won|lost|void|push)$/i.exec(clean);
    return end ? [end[2], end[1]] : [clean];
  });
  return split.flatMap((l, i) => {
    const pick = /^((?:over|under) \d{1,3}(?:\.5)?)( [+-]\d{3,6})?$/i;
    const [title, line] = [TITLE.exec(split[i + 1] ?? ""), pick.exec(l)];
    if (line && title) return [`${title[1]} ${line[1]} ${title[2]}${line[2] ?? ""}`];
    return TITLE.test(l) && pick.test(split[i - 1] ?? "") ? [] : [l];
  });
}

/** A game shown as two short codes around its start time: "BAL Today 20:15 CIN" */
const CODES = /(?:^|[^\w])([A-Z]{2,4}) (?:today|tomorrow|mon|tue|wed|thu|fri|sat|sun)[a-z]*,? .*?\d{1,2}:\d{2}.*?\b(?!AM\b|PM\b|ET\b|EST\b|EDT\b)([A-Z]{2,4})\b/i;
function readCodes(lines: string[], body: string): { line: string; event: string; league?: LeagueId } | null {
  for (const line of lines) {
    const m = CODES.exec(line);
    if (!m || m[1] !== m[1].toUpperCase() || m[2] !== m[2].toUpperCase()) continue;
    const fits = proTeams().map((l) => l.league).filter((l) => proTeam(l, m[1]) && proTeam(l, m[2]));
    // Cities share codes across leagues, and the statistic can tell which one is meant.
    const sport: LeagueId[] | null = /\b(passing|rushing|receiving|receptions?|touchdowns?|tds?)\b/i.test(body) ? ["nfl"] : /\b(rebounds?|threes|3-?pointers|reb)\b/i.test(body) ? ["nba", "wnba"]
      : /\b(strikeouts|home runs?|total bases)\b/i.test(body) ? ["mlb"] : /\b(shots on goal|saves)\b/i.test(body) ? ["nhl"] : null;
    const leagues = sport ? fits.filter((l) => sport.includes(l)) : fits;
    return { line, event: `${m[1]} @ ${m[2]}`, ...(leagues.length === 1 ? { league: leagues[0] } : {}) };
  }
  return null;
}

/** `sparse` is a second reading of a photo that finds scattered words better. */
export function parseSlip(raw: string, sparse = ""): SlipResult {
  const post = [raw, sparse].map((t) => t.slice(0, 5000).replace(/[−–—]/g, "-")).filter((t) => TAILGATE_POST.test(t)).map(parseTailgatePost);
  // Two readings of a photo can each miss something, so keep the one that made out more picks.
  if (post.length) return post.reduce((best, p) => ((p.legs?.length ?? 0) > (best.legs?.length ?? 0) ? p : best));
  if (isTailgate(raw)) return parseTailgate(raw.slice(0, 5000).replace(/[−–—]/g, "-"), sparse.slice(0, 5000).replace(/[−–—]/g, "-"));
  const text = raw.slice(0, 5000).replace(/[−–—]/g, "-").replace(/\u00a0/g, " ").replace(/ (?:[©®]|\(@\)|\(a\)) /gi, " @ ")
    .split(/\r?\n/).filter((l) => !SHARE_SCREEN.test(l.trim())).join("\n");
  const lines = joinPicks(text.split(/\r?\n/).map((l) => l.replace(/^[•·*✓✔✗✕\s]+/, "").replace(/\s+/g, " ").trim()).filter(Boolean));
  const out: SlipResult = { missing: [], notes: [] };

  out.book = BOOKS.find(([re]) => re.test(raw.slice(0, 5000)))?.[1];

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
    const clean = line.replace(/[,|·•-]?\s*\b((mon|tue|wed|thu|fri|sat|sun|today|tomorrow|jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.? \d.*|((mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?|today|tomorrow)\b.*|\d{1,2}:\d{2}.*)$/i, "").replace(/\s*[|·•,-]\s*$/, "").replace(/^ufc[^:]*:\s*/i, "").trim();
    const m = /^(.+?) (@|vs?\.?|at) (.+)$/i.exec(clean);
    if (!m || (/^at$/i.test(m[2]) && !(teamsIn(m[1]).length && teamsIn(m[3]).length))) return [];
    return [{ line, event: clean.replace(/ (at) /i, " @ ") }];
  });
  const codes = games.length ? null : readCodes(lines, lines.join("\n"));
  if (codes) games.push({ line: codes.line, event: codes.event });
  const events = [...new Set(games.map((g) => g.event))];
  if (events.length) out.event = events.length === 1 ? events[0].slice(0, 120) : `${events.length} games`;

  const named = [...new Set(LEAGUE_WORDS.filter(([re]) => re.test(text)).map(([, l]) => l))];
  if (named.length === 1) out.league = named[0];
  else if (codes?.league) out.league = codes.league;
  else {
    // City rivals share names across leagues, so take a league only when it clearly leads.
    out.league = majority((events.length ? events : lines).flatMap((l) => teamsIn(l)));
  }

  const other = lines.filter((l) => !games.some((g) => g.line === l));
  const picks = [...new Set(other.map(strip).filter(isPick))];
  const body = other.join("\n");
  if (parlay) out.market = "Parlay";
  else if (PROP.test(body)) out.market = "Player prop";
  else if (/\b(money ?line|fight winner|to win fight)\b/i.test(body)) out.market = "Moneyline";
  else if (/\b(spread|run line|puck line)\b/i.test(body)) out.market = "Spread";
  else if (/\btotal\b/i.test(body) || /^(over|under)\b/im.test(body)) out.market = "Total";
  else if (picks.some((p) => /[+-]\d{1,2}(\.5)?$/.test(p))) out.market = "Spread";

  if (parlay) {
    const count = /\b(\d+)[ -]*(pick|leg|team)/i.exec(text)?.[1];
    const legs = readLegs(lines, new Map(games.map((g) => [g.line, g.event])), out.league);
    // Far more than the slip says means the rest of the screen was read too.
    const isMess = Boolean(count) && legs.length > Number(count);
    if (legs.length > 1 && legs.length <= 30 && !isMess) {
      out.legs = legs;
      // A mixed parlay has no single league; the first pick's is as good as any.
      out.league ??= events.length ? legs[0].league : undefined;
    }
    if (count && !isMess && Number(count) !== legs.length) out.notes.push(`The slip says ${count} picks, but ${legs.length} ${legs.length === 1 ? "was" : "were"} found.`);
    if (isMess) out.notes.push("The picks couldn't be told apart, so add them by hand.");
    out.selection = `${count ? `${count}-leg parlay` : "Parlay"}${picks.length && !isMess ? `: ${picks.join(", ")}` : ""}`;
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
  return listMissing(out);
}
