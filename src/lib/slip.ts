import { proTeam, proTeams, teamsIn } from "./data/live/teams";
import { decimalToAmerican, formatAmerican, isValidAmerican, profitOnWin } from "./odds";
import { schoolOf } from "./team-colors";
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
  [/draft\s?kings|\bDK\d{8,}|\bDK social\b/i, "DraftKings"], [/fan\s?duel|\bbet id:? ?[o0]\/\d{5,}\/\d+/i, "FanDuel"], [/bet\s?mgm/i, "BetMGM"], [/caesars/i, "Caesars"],
  [/espn\s?bet|the\s?score\s?bet/i, "theScore Bet"], [/fanatics/i, "Fanatics"], [/bet\s?rivers/i, "BetRivers"], [/bet365/i, "bet365"], [/hard rock/i, "Hard Rock Bet"], [/\btailgate\b/i, "Tailgate"],
];
const LEAGUE_WORDS: [RegExp, LeagueId][] = [
  [/\b(ncaaf|cfb|college football|ncaa football)\b/i, "ncaaf"], [/\b(ncaab|ncaam|cbb|college basketball|ncaa basketball)\b/i, "ncaab"],
  [/\bwnba\b/i, "wnba"], [/\b(ufc|mma)\b/i, "mma"],
  [/\b(nfl|pro football)\b/i, "nfl"], [/\b(nba|pro basketball)\b/i, "nba"], [/\b(mlb|pro baseball)\b/i, "mlb"], [/\b(nhl|pro hockey)\b/i, "nhl"],
];
const PROP = /\b(passing|rushing|receiving|receptions|rebounds|assists|strikeouts|home runs?|hits|total bases|touchdowns?|tds?|threes|3-?pointers|three pointers|shots on goal|saves|goal\s?scorer|player)\b|(?<!total )\bpoints\b/i;
const ODDS = /(?<![\w.,$])[+-]\s?\d{3,6}(?![\d.,]\d|\w)/g;
const SAME_AS_LINE = /^(moneyline|money line|spread|point spread|run line|puck line|total|totals|total points|total runs|total goals|spread betting|spreads|game total|game lines?|fight winner|to win fight)( \(.*\))?$/i;
const PART = /\b(1st|2nd|3rd|4th|first|second|third|fourth) (half|quarter|period|\d* ?innings?)\b|\bteam total\b/i;
const STATUS = /^(won|win|winner|lost|loss|open|pending|live|settled|push|pushed|void|voided|cashed out)[.!]?$/i;
const NOISE = [
  STATUS, SAME_AS_LINE,
  // The app's own tab bar
  /^((all|open|live|settled|won|lost)( |$)){2,}/i,
  /\b(wager|stake|risk|payout|to pay|to win|paid|returns?|cash(ed)? ?out|bet id|placed|bonus bet|free bet|my bets|bet slip|receipt|share|profit boost|final score|responsibly|gambl)/i,
  /\bDK\d{6,}/i, /\$\s?\d/, /^ufc\b/i, /^(nfl|w?nba|mlb|nhl|ufc|mma|ncaa\w?|cfb|cbb|college (foot|basket)ball)$/i,
  /^(draft\s?kings|fan\s?duel|bet\s?mgm|caesars|espn\s?bet|the\s?score\s?bet|bet\s?rivers|bet365|fanatics|bet\s?rivers|hard rock( bet)?)( sportsbook)?$/i,
  /^(straight|single|sgpx?|same game parlay)\b/i, /\bparlay\b/i, /^\d+ (picks?|legs?)\b/i,
  // Dates, times and bare numbers such as scores
  /\b\d{1,2}:\d{2}\b/, /^(mon|tue|wed|thu|fri|sat|sun|today|tomorrow)\w*\b.*\d/i, /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d/i, /^[\d\s.:/-]+$/,
];

/** Pairs "Wager" and payout labels with amounts, in reading order, since copied columns can put labels first. */
function readMoney(text: string) {
  const waiting: string[] = [];
  const found: Record<string, number> = {};
  let wagers = 0;
  // "Play $20+" in an ad is not a bet.
  const token = /\b(total wager|wager|total stake|stake|risk|bet amount|bet(?= \$))\b|\b(to win)\b|\b(total payout|potential payout|pa[yv]out|to pay|to return|total return|returned|returns?|paid|won on fanduel)\b|\$\s?([\d,]+(?:\.\d{1,2})?)(?![\d.]*\+)/gi;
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
const isPick = (l: string) => /[a-z]{2}|^[a-z]\d/i.test(l) && !NOISE.some((re) => re.test(l));

const majority = (leagues: LeagueId[]): LeagueId | undefined => {
  const votes = new Map<LeagueId, number>();
  for (const l of leagues) votes.set(l, (votes.get(l) ?? 0) + 1);
  const ranked = [...votes].sort((a, b) => b[1] - a[1]);
  return ranked.length && ranked[0][1] !== ranked[1]?.[1] ? ranked[0][0] : undefined;
};

/** Holds the place of a game too blurry to read, so its pick isn't given the next one. */
const UNREAD = "?";
const BLURRY = "too blurry to read";
const blurryNote = (count: number) => `${count === 1 ? "One game was" : `${count} games were`} ${BLURRY}, so add ${count === 1 ? "it" : "them"} by hand.`;
const isProCode = (code: string) => proTeams().some((l) => proTeam(l.league, code));
/** "MN @ IND", where a thin letter went missing. Some colleges do have two-letter codes. */
const losesLetter = (event = "") => event.split(" @ ").some((side) => /^[A-Z]{2}$/.test(side) && !isProCode(side));
/** How many picks the slip says it has, or 0. */
const pickCount = (r: SlipResult) => Number(/^(\d+)-leg/.exec(r.selection ?? "")?.[1] ?? 0);
/** Whether a second look at the photo has nothing to add. */
export const isComplete = (r: SlipResult) => !r.missing.length && Boolean(r.result) && !losesLetter(r.event) && !r.legs?.some((l) => !l.event || losesLetter(l.event)) && (r.market !== "Parlay" || (r.legs !== undefined && r.legs.length === (pickCount(r) || r.legs.length)));

/** A badge or checkbox read as a letter or two. Team codes have at least two capitals. */
const isScrap = (l: string) => l.length < 7 && !/[A-Z]{2}|\d{2}|[A-Za-z]{3}|\$\d/.test(l);

/** "WAS Today 16:30 JAX" */
const GAME_TIME = /\b((?:today|tomorrow|mon|tue|wed|thu|fri|sat|sun)[a-z]* \d{1,2}:\d{2})\b/i;

/** Small team codes beside a badge often come out garbled. The second look gives each word its own line and tends to get them. */
function mendCodes(raw: string, sparse: string): string {
  const timeOf = (l: string) => (/ @ [A-Za-z]{2}|\$/.test(l) || l.length > 45 ? null : GAME_TIME.exec(l));
  const words = (t = "") => t.replace(/\bwatch\b/i, "").match(/(?<![A-Za-z])[A-Za-z]{2,5}(?![A-Za-z])/g) ?? [];
  const seen = new Map<string, [string | undefined, string | undefined][]>();
  const lines = sparse.split("\n").map((l) => l.trim()).filter((l) => l && !isScrap(l));
  lines.forEach((l, i) => {
    const m = timeOf(l);
    if (!m) return;
    const code = (t = "") => (/[A-Za-z]{6}|\d{2}/.test(t) ? undefined : words(t).filter((w) => /^[A-Z]/.test(w)).at(-1));
    const after = [l.slice(m.index + m[0].length), ...lines.slice(i + 1, i + 3)].map(code).filter((c) => c !== undefined);
    const before = code(l.slice(0, m.index)) ?? code(lines[i - 1]);
    const key = m[1].toLowerCase();
    seen.set(key, [...(seen.get(key) ?? []), before || after.length < 2 ? [before, after[0]] : [after[0], after[1]]]);
  });
  const split = raw.split("\n");
  const count = (key: string) => split.filter((l) => timeOf(l)?.[1].toLowerCase() === key).length;
  const rank = (c: string) => (c === c.toUpperCase() ? 2 : 0) + (isProCode(c) ? 1 : 0);
  const better = (a: string | undefined, b: string | undefined) => {
    if (!a || !b || a === b) return a ?? b;
    return rank(b) > rank(a) || (rank(b) === rank(a) && !isProCode(a) && b.length > a.length) ? b : a;
  };
  const known = (c?: string) => (c && (isProCode(c) || (c.length > 2 && schoolOf(c))) ? c.toUpperCase() : c);
  // "JAX" and "UCLA" can't be playing each other.
  const canMeet = (a: string, h: string) => proTeams().some((l) => proTeam(l.league, a) && proTeam(l.league, h)) || ![[a, h], [h, a]].some(([x, y]) => isProCode(x) && !schoolOf(x) && schoolOf(y));
  // "MN" against "IND" lost a thin letter. Two-letter colleges are left alone.
  const fuller = (c: string, other: string) => {
    if (!/^[A-Z]{2}$/.test(c) || isProCode(c) || /^(BC|GT|KU|MD|ND|OU|SC|TT|UK|UT|VT|WF)$/.test(c)) return c;
    const shape = new RegExp(`^${c[0]}I${c[1]}$`);
    return [...new Set(proTeams().filter((l) => proTeam(l.league, other)).flatMap((l) => l.teams.map((t) => t.abbr)).filter((t) => shape.test(t)))][0] ?? c;
  };
  const used = new Map<string, number>();
  return split.map((l) => {
    const m = timeOf(l);
    if (!m) return l;
    const key = m[1].toLowerCase();
    const [left, right] = [l.slice(0, m.index), l.slice(m.index + m[0].length).replace(/^ ?[ap]m\b( et)?/i, "")];
    const at = used.get(key) ?? 0;
    used.set(key, at + 1);
    const games = seen.get(key) ?? [];
    // Games that start together can only be told apart when both looks found them all.
    const game = games.length === count(key) ? games[at] : undefined;
    if (!left.trim() || !right.trim()) return l;
    const [x, y] = [known(better(words(left).at(-1), game?.[0])), known(better(words(right)[0], game?.[1]))];
    const [a, h] = [x && y && fuller(x, y), x && y && fuller(y, x)];
    return a && h && canMeet(a, h) ? `${a} ${m[1]} ${h}` : l;
  }).join("\n");
}

/** A slip gives a college team's code but never the sport, so this goes by the time of year. */
const collegeSport = (): LeagueId => ([7, 8, 9, 10].includes(new Date().getMonth()) ? "ncaaf" : "ncaab");
const COLLEGE_NOTE = "Check the league on your college picks. The slip doesn't say football or basketball.";

/** Splits a parlay into picks. Slips name the game either above or below its picks. */
function readLegs(lines: string[], eventOf: Map<string, string>, fallback: LeagueId | undefined, leagueOf: Map<string, LeagueId>): BetLeg[] {
  let legs: { selection: string; label: string; event: string; sure: boolean }[] = [];
  const firstEvent = lines.findIndex((l) => eventOf.has(l));
  // A real pick has a price, a number or a bet type. Anything else may be a stray word from the screen.
  const isSure = (l: string, next = "") => strip(l) !== l || PROP.test(l) || /\b(over|under|ml)\b|[+-]\d|\d\+/i.test(l) || SAME_AS_LINE.test(next);
  const pickAt = (sure: boolean) => lines.findIndex((l, i) => !eventOf.has(l) && isPick(strip(l)) && (!sure || isSure(l, lines[i + 1])));
  const firstPick = pickAt(true) < 0 ? pickAt(false) : pickAt(true);
  const eventFirst = firstEvent >= 0 && firstEvent < firstPick;
  const shared = lines.some((l) => /\bsgp|same game/i.test(l));
  let event = "";
  for (const [i, line] of lines.entries()) {
    const game = eventOf.get(line);
    if (game !== undefined) {
      if (eventFirst) event = game;
      else for (const leg of legs) leg.event ||= game;
      continue;
    }
    const text = strip(line);
    const last = legs.at(-1);
    const size = legs.length;
    if (last && PART.test(text) && !/\b(over|under)\b|[+-]\d/i.test(text)) last.selection += ` (${text})`;
    else if (last && !last.label && SAME_AS_LINE.test(text)) last.label = text;
    else if (!isPick(text)) continue;
    // "Josh Allen 250+", then "Passing Yards" on its own line
    else if (last && PROP.test(text) && !PROP.test(last.selection) && !/\d/.test(text) && !last.label) last.selection += `, ${text}`;
    else legs.push({ selection: text, label: "", event, sure: isSure(line) });
    // Except in a same game parlay, a second pick under one game means its own game wasn't read.
    if (!shared && legs.length > size && isSure(line, lines[i + 1])) event = "";
  }
  const sure = legs.filter((l) => l.sure || l.label);
  if (sure.length > 1) legs = sure;
  const only = shared && new Set(eventOf.values()).size === 1 ? [...eventOf.values()][0] : "";
  return legs.map((leg): BetLeg => {
    const at = (leg.event || only).replace(UNREAD, "");
    const market: BetMarket = PROP.test(leg.selection) ? "Player prop"
      : /money|fight/i.test(leg.label) ? "Moneyline" : /spread|run line|puck line/i.test(leg.label) ? "Spread" : /total/i.test(leg.label) || /^(over|under)\b/i.test(leg.selection) ? "Total"
      : /[+-]\d{1,2}(\.5)?$/.test(leg.selection) ? "Spread" : "Moneyline";
    const school = market === "Player prop" || market === "Total" ? at.split(" @ ").some((t) => schoolOf(t)) : schoolOf(leg.selection.replace(/ [+-]?\d.*$/, "")) !== null;
    return { league: leagueOf.get(at) ?? majority(teamsIn(at)) ?? majority(teamsIn(leg.selection)) ?? (school ? (fallback === "ncaaf" || fallback === "ncaab" ? fallback : collegeSport()) : undefined) ?? (market === "Total" && Number(/\d{3}/.exec(leg.selection)?.[0]) > 190 ? "nba" : fallback) ?? "nfl", event: at.slice(0, 120), market, selection: leg.selection.slice(0, 120), result: "pending" };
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
const LINE = "(?:(?:over|under) \\(?\\d{1,3}(?:\\.5)?\\)?|\\d{1,3}\\+)";
const PRICE = "[+-]\\d{3,6}";
/** Buttons, tabs and menus around a bet in the sportsbooks' own apps. */
const SCREEN = /^(my activity|my bets|deposit|home|live|casino|sports|rewards|active settled|betting groups|straight bet|single)\b(?!.*\d{3})|track on lock|trades pick|horse bets|^(open|active) settled|^\W*share\W*$|^\d{1,2}:\d{2}(?! ?[ap]m)\D{0,14}$/i;
const CLOSING = /^(.*\S)\s+(open|live|won|lost|void|push)$/i;

/** A player's photo or a team's badge often turns into stray marks and letters in front of the name. */
function dropBadge(line: string): string {
  const words = line.replace(/^[^A-Za-z0-9+-]+/, "").split(" ");
  const name = (w: string) => /^[A-Z][A-Za-z.'’-]+$/.test(w);
  while (words.length > 2 && !/^(over|under)$/i.test(words[0])) {
    const stray = !/[A-Za-z]/.test(words[0]) ? !/^\d{2}$/.test(words[0]) || !/^[a-z]/.test(words[1]) : !/^[A-Za-z0-9.'’&()-]+$/.test(words[0]) || /^[a-z]/.test(words[0]) || /^\w$|^[^(]*\)/.test(words[0])
      // "Hs Lauri Markkanen", but not "CJ McCollum"
      || (/^[A-Z][A-Za-z]$/.test(words[0]) && words.length > 3 && name(words[1]) && name(words[2]) && !/^(jr|sr|ii|iii|over|under)/i.test(words[2]) && !new RegExp(`^${STAT}`, "i").test(words[2]) && !teamsIn(words.slice(0, 3).join(" ")).length);
    if (!stray) break;
    words.shift();
    words[0] = words[0].replace(/^[^A-Za-z0-9+-]+/, "");
  }
  return words.join(" ");
}

const calm = (t: string) => (t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s'’.-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()) : t);
const statName = (t: string) => calm(t.replace(/\s*\b[o0]+\/u\b.*$/i, "").replace(/^player\s+/i, "").replace(/\s*[=*~]\s*$/, "").trim());
const sameWords = (a: string, b: string) => a.toLowerCase().replace(/[^a-z]/g, "") === b.toLowerCase().replace(/[^a-z]/g, "");

/** Where the last statistic in a line ends, before any stray marks. */
const lastStat = (line: string) => Math.max(...[...line.matchAll(new RegExp(`\\b${STAT}`, "gi"))].map((m) => m.index + m[0].length), 0) || line.length;

/** Turns a screenshot's lines into one readable line per pick, without the app around it. */
function tidy(input: string[]): string[] {
  const moneyWords = /^(total wager|wager|stake|total payout|potential payout|payout|returned|won on fanduel|\s)+$/i;
  let lines = input.map((l) => l.replace(/^[^A-Za-z0-9$+-]+/, "").replace(/-[=~]\s?(?=\d)/, "-").replace(/ ?(?:[1lI!|\]] ?)?[=~|\]] ?(?=[+-]\d{3})/g, " ")
    // The reader often takes the divider for a 1 or an l
    .replace(/^((?:over|under) \d{1,3}(?:\.5)?) [1lI!] (?=[+-]\d{3})/i, "$1 ").replace(/\s*[|]$/, "").replace(/\((\d{1,3}(?:\.5)?)\)/, "$1").replace(/\b(over|under)(?=\d)/i, "$1 ")
    // A price that came out as scraps, such as "Over 27.5 1 =" or "Under 277.5 -14". The payout gives it instead.
    .replace(/((?:over|under) \d{1,3}(?:\.5)?) (?:[1lI!|] ?)?(?:[^\w\s]+|[+-]\d{1,2}|\d{3}|[+-][a-z]{1,2})$/i, "$1").replace(/([A-Za-z] [+-]\d{1,2}(?:\.5)?) [+-]\d{0,2}[oOlI]?$/, "$1").trim());
  // Everything above an open bet slip is the screen behind it.
  const sheet = lines.findIndex((l) => /^bet slip\b/i.test(l));
  if (sheet > 0 && lines.slice(sheet).some((l) => /\bparlay\b/i.test(l))) lines = lines.slice(sheet);
  // What's left of a checkbox and a badge, on its own or in front of the bet type
  lines = lines.filter((l) => !isScrap(l)).map((l) => {
    const m = /^((?:\w{1,2}[^A-Za-z0-9]+)+)([A-Za-z ]+)$/.exec(l);
    return (m && SAME_AS_LINE.test(m[2]) ? m[2] : l.replace(/^[Oo0][oe0]? (?:[^A-Za-z0-9\s]+ |Qe )?(?=[A-Z][A-Za-z])/, "")).replace(/\bOf?\/U\b/g, "O/U");
  });
  // DraftKings' bet slip: "JAX Jaguars | Moneyline", with dashes under each game's name
  lines = lines.flatMap((l) => {
    const m = /^(.*[A-Za-z0-9].*?) ?\| ?(.+)$/.exec(l);
    return m && (SAME_AS_LINE.test(m[2]) || /\bo\/u$/i.test(m[2])) ? [m[1], m[2]] : [/ @[ _]/.test(l) ? l.replace(/_/g, " ").replace(/(today|tomorrow)\. ?(?=\d)/i, "$1 ").replace(/\. (?=@)/, " ").replace(/[^A-Za-z0-9@)]+(?=(today|tomorrow|(mon|tue|wed|thu|fri|sat|sun)[a-z]*) \d)/i, " ").replace(/ [^\s@] (?=(today|tomorrow|(mon|tue|wed|thu|fri|sat|sun)[a-z]*) \d)/i, " ").replace(/\s+/g, " ") : l];
  });
  // "JAX Jaguars, Under 13.5, UCLA" under a parlay's heading repeats the picks listed below it.
  lines = lines.filter((l, i) => { const parts = l.split(", "); return parts.length < 2 || !(parts.length === Number(/^(\d+) pick parlay/i.exec(lines[i - 1] ?? "")?.[1]) || parts.every((p) => lines.some((x, j) => j > i && x.includes(p)))); });
  // "UCLA 229" above "Moneyline" is a price that lost its sign, which the payout can give instead.
  lines = lines.map((l, i) => (/^money ?line$/i.test(lines[i + 1] ?? "") ? l.replace(/([A-Za-z]{3}) \d{3}$/, "$1") : l));
  // A misread code can be put right when the pick above it names the same team: "UCLA", then "ucta Today 18:00 MARY"
  lines = lines.map((l, i) => {
    const team = lines.slice(Math.max(0, i - 3), i).map((x) => /^(?:.{0,6} )?([A-Z]{3,5})(?: [+-]\d+(?:\.5)?)*$/.exec(x)?.[1]).findLast(Boolean);
    if (!team || !/\b\d{1,2}:\d{2}\b/.test(l) || new RegExp(`\\b${team}\\b`).test(l)) return l;
    return l.replace(/[A-Za-z]{3,5}/g, (w) => (w.length === team.length && !WHEN.test(w) && [...w.toUpperCase()].filter((c, j) => c !== team[j]).length <= 1 ? team : w));
  });
  // "Jalen Brunson Over 27.5", then its price alone
  lines = lines.flatMap((l, i) => (new RegExp(`^${PRICE}$`).test(l) && new RegExp(`${LINE}$`, "i").test(lines[i - 1] ?? "") ? [] : new RegExp(`${LINE}$`, "i").test(l) && new RegExp(`^${PRICE}$`).test(lines[i + 1] ?? "") ? [`${l} ${lines[i + 1]}`] : [l]));
  // A status badge beside a pick, in the corner of its card
  lines = lines.flatMap((l) => {
    const m = CLOSING.exec(l);
    return m && !STATUS.test(l) && (new RegExp(`${PRICE}$`).test(m[1]) || PROP.test(m[1]) || SAME_AS_LINE.test(m[1]) || SCREEN.test(m[1]) || /^\d{3}$|\b(single|straight)( bet)?$/i.test(m[1])) ? [m[2], m[1]] : [l];
  });
  // "Points + Rebounds =" / "+ Assists O/U"
  for (let i = lines.length - 1; i > 0; i--) {
    const [above, line] = [lines[i - 1], lines[i]];
    const wrapped = PROP.test(above) && ((/^[^A-Za-z0-9]*\+\s*[A-Za-z]/.test(line) && PROP.test(line)) || (/[+&]$/.test(above) && new RegExp(`^${STAT}`, "i").test(line)) || /^\W*o+\/u$/i.test(line)
      || (new RegExp(`^(?:\\w{1,3} )?\\W*${STAT}.*o/u$`, "i").test(line) && !/o\/u$/i.test(above) && lines.slice(Math.max(0, i - 3), i - 1).some((l) => /\b(over|under) \d/i.test(l))));
    if (wrapped) lines.splice(i - 1, 2, /o\/u$/i.test(line) && !PROP.test(line) ? `${above} O/U` : `${above.slice(0, lastStat(above))} + ${line.slice(Math.max(0, line.search(new RegExp(`\\b${STAT}`, "i"))))}`);
  }
  // Two codes around a start time, when each landed on its own line
  lines = lines.flatMap((l, i) => (/^\W*(\w{1,2} )?[A-Za-z]{2,4}( \w{1,3})?\W*$/.test(l) && /^(today|tomorrow|final|(mon|tue|wed|thu|fri|sat|sun)[a-z]*)\b/i.test(lines[i + 1] ?? "") && /^\W*(\d{1,3} )?[A-Za-z]{2,4}( \w{1,2})?\W*$/.test(lines[i + 2] ?? "") ? [`${l} ${lines[i + 1]} ${lines[i + 2]}`] : [l]));
  // FanDuel puts amounts above their labels
  for (let i = 0; i + 1 < lines.length; i++) {
    if (/^(\$\s?[\d,.]+\s*)+$/.test(lines[i]) && moneyWords.test(lines[i + 1]) && !moneyWords.test(lines[i - 1] ?? "")) {
      const [amounts, labels] = [lines[i], lines[i + 1]];
      lines.splice(i, 2, labels, amounts);
      i++;
    }
  }

  // Each prop becomes "Lauri Markkanen Over 27.5 Points + Rebounds + Assists -122"
  const out: string[] = [];
  const over = new RegExp(`^(.*?)\\b(${LINE})(?: (${PRICE}))?$`, "i");
  const overStat = new RegExp(`^(${LINE}) ((?:player )?${STAT}.*)$`, "i");
  const title = new RegExp(`^(.{3,60}?)(?: -|:)? (${STAT}.*?)( [o0]+/u)?$`, "i");
  const only = new RegExp(`^(?:player )?${STAT}`, "i");
  const scorer = new RegExp(`^(?:(?:anytime|first|last|1st) )?(?:touchdown|td|goal) ?scorer(?: ${PRICE})?$`, "i");
  for (let i = 0; i < lines.length; i++) {
    const m = over.exec(lines[i]);
    // A status badge can land between the two
    const at = STATUS.test(lines[i + 1] ?? "") ? i + 2 : i + 1;
    // The price can sit beside either line
    const [, next, below] = new RegExp(`^(.*?)(?: (${PRICE}))?$`).exec(lines[at] ?? "")!;
    const split = overStat.exec(next);
    const priced = new RegExp(`^(.*[A-Za-z]{2}.*?) (${PRICE})$`).exec(lines[i]);
    let pick = "";
    const odds = m?.[3] ?? below;
    const plain = lines[i].replace(new RegExp(` ${PRICE}$`), "");
    if (SAME_AS_LINE.test(next)) pick = "";
    else if (!m && scorer.test(next) && /^\D+$/.test(plain) && isPick(plain)) pick = `${dropBadge(plain)} ${calm(next)}${priced ? ` ${priced[2]}` : below ? ` ${below}` : ""}`;
    else if (m && only.test(next) && m[1].trim()) pick = `${dropBadge(m[1].trim())} ${m[2]} ${statName(next)}${odds ? ` ${odds}` : ""}`;
    else if (m) {
      const t = title.exec(next);
      const who = dropBadge(m[1].trim());
      const named = t ? dropBadge(t[1].trim()) : "";
      if (t && /[A-Za-z]{2}/.test(named) && (!who || !/[A-Za-z]{3}/.test(who) || sameWords(who, named))) pick = `${who.length > 2 && sameWords(who, named) ? who : calm(named)} ${m[2]} ${statName(t[2])}${odds ? ` ${odds}` : ""}`;
    } else if (split && priced && !PROP.test(priced[1])) pick = `${dropBadge(priced[1])} ${split[1]} ${statName(split[2])} ${priced[2]}`;
    if (pick) {
      if (at > i + 1) out.push(lines[i + 1]);
      out.push(pick);
      i = at;
    } else out.push(lines[i]);
  }

  // Everything above the bet itself is the app's own screen.
  const price = new RegExp(`(^|\\s)${PRICE}$`);
  const start = out.findIndex((l, i) => price.test(l) || over.test(l) || /\bparlay\b|\bsgpx?\b/i.test(l) || (/[a-z]{3}.* [+-]\d{1,2}(\.5)?$/i.test(l) && !/deposit/i.test(l)) || SAME_AS_LINE.test(out[i + 1] ?? "") || (PROP.test(l) && /\d/.test(l)));
  const alone = start > 0 && !/[a-z]{2}/i.test(out[start].replace(new RegExp(PRICE, "g"), ""));
  return out.filter((l, i) => {
    if (SCREEN.test(l) && !BOOKS.some(([re]) => re.test(l))) return false;
    return start < 0 || i >= start || (alone && i === start - 1) || STATUS.test(l) || /\$\s?\d/.test(l) || LEAGUE_WORDS.some(([re]) => re.test(l)) || BOOKS.some(([re]) => re.test(l)) || / (@|vs?\.?|at) /i.test(l) || moneyWords.test(l) || /\b(bonus|free) bet\b|cashed out/i.test(l);
  }).map((l) => (/\bparlay\b/i.test(l) ? l : price.test(l) || SAME_AS_LINE.test(out[out.indexOf(l) + 1] ?? "") || /[+-]\d{1,2}(\.5)?$/.test(l) ? dropBadge(l) : l));
}

/** A game shown as two short codes around its start time or result: "BAL Today 20:15 CIN", "BUF 108 Final 114 KC" */
const WHEN = /\b(q[1-4]|p[1-3]|today|tomorrow|mon|tue|wed|thu|fri|sat|sun|final|live|halftime|\d(?:st|nd|rd|th))[a-z]*\b/i;
function readCodes(lines: string[], body: string): { line: string; event: string; league?: LeagueId }[] {
  return lines.flatMap((line) => {
    const when = WHEN.exec(line);
    if (!when || line.length > 60) return [];
    const codes = (t: string) => t.replace(/\b(AM|PM|ET|EST|EDT|OT)\b/g, " ").match(/(?<![A-Z])[A-Z]{2,4}(?![A-Za-z])/g) ?? [];
    const [left, right] = [codes(line.slice(0, when.index)), codes(line.slice(when.index + when[0].length))];
    const fitting = (a: string, h: string) => proTeams().map((l) => l.league).filter((l) => proTeam(l, a) && proTeam(l, h));
    const pairs = left.flatMap((a) => right.map((h) => ({ a, h, fits: a === h ? [] : fitting(a, h) })));
    // Stray letters can look like a code, so prefer two that belong to one league.
    const loose = (t: string) => (t.match(/(?<![A-Za-z])[A-Za-z]{2,4}(?![A-Za-z])/g) ?? []).flatMap((w) => [w.toUpperCase(), ...(w.startsWith("p") ? [`D${w.slice(1).toUpperCase()}`] : [])]);
    const pair = pairs.find((p) => p.fits.length)
      // Small type loses its capitals: "Bos Today 21:40 uta"
      ?? loose(line.slice(0, when.index)).flatMap((a) => loose(line.slice(when.index + when[0].length)).map((h) => ({ a, h, fits: a === h ? [] : fitting(a, h) }))).find((p) => p.fits.length) ?? (left.length === 1 && right.length === 1 && left[0] !== right[0] && /final|\d{1,2}:\d{2}/i.test(line) ? pairs[0] : undefined);
    if (!pair) return [];
    // Cities share codes across leagues, and the statistic can tell which one is meant.
    const sport: LeagueId[] | null = /\b(passing|rushing|receiving|receptions?|touchdowns?|tds?)\b/i.test(body) ? ["nfl"] : /\b(rebounds?|threes|3-?pointers|reb)\b/i.test(body) ? ["nba", "wnba"]
      : /\b(strikeouts|home runs?|total bases)\b/i.test(body) ? ["mlb"] : /\b(shots on goal|saves)\b/i.test(body) ? ["nhl"] : null;
    // Points add up with other statistics only in basketball, and hockey players don't score many.
    const scored = /\b(?:(?:over|under) )?(\d{1,3}(?:\.5)?)\+? (?:points|assists)/i.exec(body);
    const hoops: LeagueId[] | null = /\b(points|assists) \+|\+ (points|assists)\b/i.test(body) || Number(scored?.[1] ?? 0) > 5 ? ["nba", "wnba"] : null;
    // So can a team named in the pick
    const named = pair.fits.filter((l) => teamsIn(body).includes(l));
    const total = Number(/\b(?:over|under) (\d{1,3}(?:\.5)?)\b/i.exec(body)?.[1] ?? 0);
    const size: LeagueId[] | null = PROP.test(body) || !total ? null : total > 190 ? ["nba"] : total > 120 ? ["nba", "wnba"] : total > 25 ? ["nfl"] : null;
    // The WNBA plays from May to October, and the NBA rests from July to September.
    const month = new Date().getMonth();
    const season: LeagueId[] = proTeams().map((l) => l.league).filter((l) => !(l === "wnba" && (month < 4 || month > 9)) && !(l === "nba" && month > 5 && month < 9));
    const leagues = [sport, hoops, named.length ? named : null, size, season].reduce<LeagueId[]>((rest, by) => { const kept = by ? rest.filter((l) => by.includes(l)) : rest; return kept.length ? kept : rest; }, pair.fits);
    return [{ line, event: `${pair.a} @ ${pair.h}`, ...(leagues.length === 1 ? { league: leagues[0] } : {}) }];
  });
}

/** `sparse` is a second reading of a photo that finds scattered words better. */
export function parseSlip(raw: string, sparse = ""): SlipResult {
  const post = [raw, sparse].map((t) => t.slice(0, 5000).replace(/[−–—]/g, "-")).filter((t) => TAILGATE_POST.test(t)).map(parseTailgatePost);
  // Two readings of a photo can each miss something, so keep the one that made out more picks.
  if (post.length) return post.reduce((best, p) => ((p.legs?.length ?? 0) > (best.legs?.length ?? 0) ? p : best));
  if (isTailgate(raw)) return parseTailgate(raw.slice(0, 5000).replace(/[−–—]/g, "-"), sparse.slice(0, 5000).replace(/[−–—]/g, "-"));
  // A list of bets ends each one with its own number. The first is read and the rest are left for another scan.
  const numbers = [...raw.matchAll(/^.*\bbet ?id\b.*$/gim)];
  const cut = numbers.length > 1 && /\b(wager|stake)\b/i.test(raw.slice(0, numbers[0].index)) ? numbers[0].index + numbers[0][0].length : undefined;
  const first = parseBet(mendCodes(raw.slice(0, cut), sparse));
  if (cut) {
    first.notes.push("There's more than one bet in this picture, and this is the first. Scan the others on their own.");
    return first;
  }
  // The second look only fills gaps, since it loses which words belong together.
  // On a screen with no price, stake or game, scattered words would only add up to a bet nobody made.
  if (!sparse || isComplete(first) || (first.odds === undefined && first.stake === undefined && !first.event)) return first;
  const second = parseBet(sparse);
  if (first.legs && second.legs) {
    first.legs = first.legs.map((l) => (l.event ? l : { ...l, ...(({ event, league }) => (event ? { event, league } : {}))(second.legs!.find((x) => x.selection === l.selection) ?? l) }));
    const blank = first.legs.filter((l) => !l.event).length;
    first.notes = first.notes.flatMap((n) => (!n.includes(BLURRY) ? [n] : blank ? [blurryNote(blank)] : []));
  }
  // Underlined names can hide whole picks from the first look.
  const count = pickCount(second);
  const named = (legs?: BetLeg[]) => (legs?.length === count ? legs.filter((l) => l.event).length : -1);
  if (count > 1 && named(second.legs) > named(first.legs)) {
    first.legs = second.legs;
    const blank = count - named(second.legs);
    const games = new Set(second.legs!.flatMap((l) => (l.event ? [l.event] : []))).size + blank;
    first.event = games > 1 ? `${games} games` : second.event;
    first.league = second.league;
    first.selection = second.selection;
    first.notes = [...new Set([...first.notes.filter((n) => !/^The slip says|^The picks couldn't/.test(n) && !n.includes(BLURRY)), ...second.notes.filter((n) => n === COLLEGE_NOTE), ...(blank ? [blurryNote(blank)] : [])])];
  }
  const out: SlipResult = { ...second, ...Object.fromEntries(Object.entries(first).filter(([, v]) => v !== undefined)), missing: [], notes: first.notes };
  if (!first.legs && second.legs && first.market !== "Parlay") delete out.legs;
  return listMissing(out);
}

function parseBet(raw: string): SlipResult {
  const source = raw.slice(0, 5000).replace(/[−–—]/g, "-").replace(/\u00a0/g, " ").replace(/ (?:[©®]|\(@\)|\(a\)) /gi, " @ ")
    .split(/\r?\n/).filter((l) => !SHARE_SCREEN.test(l.trim())).join("\n");
  const lines = tidy(source.split(/\r?\n/).map((l) => l.replace(/^[•·*✓✔✗✕\s]+/, "").replace(/\s+/g, " ").trim()).filter(Boolean));
  const text = lines.join("\n");
  const out: SlipResult = { missing: [], notes: [] };

  out.book = BOOKS.find(([re]) => re.test(raw.slice(0, 5000)))?.[1];

  // The amount typed beside a bet slip's "+$1 +$5 +$20" buttons, for when its big button can't be read. "125" may be 12.5, so that's left out.
  const typed = /^\+\W?\d?1 \+\W?\d?5 \+\W?20 \$ ?(\d{1,2}|\d+\.\d{1,2})$/m.exec(source)?.[1];
  const { stake, profit, payout, wagers } = readMoney(typed && !/\bbet \$[\d,]+\.\d{2}\b/i.test(text) ? `Stake $${typed}\n${text.replace(/^.*\bbet \$.*$/gim, "")}` : text);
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
  // Without a readable badge, the words around the payout still tell.
  else if (payout !== undefined && /\b(returned|paid|won on fanduel)\b|(?<!to )\breturn\b/i.test(text)) out.result = stake && payout === stake ? "push" : "won";
  else if (stake && (/\b(potential payout|to pay|to win|total payout)\b/i.test(text) || /cash out:? \$/i.test(source))) out.result = "pending";

  // The game: "BUF Bills @ KC Chiefs", or "at" when both sides are teams we know.
  const games = lines.flatMap((line) => {
    const clean = line.replace(/[,|·•-]?\s*\b((mon|tue|wed|thu|fri|sat|sun|today|tomorrow|jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.? \d.*|((mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?|today|tomorrow)\b.*|\d{1,2}:\d{2}.*)$/i, "").replace(/\s*[|·•,-]\s*$/, "").replace(/^ufc[^:]*:\s*/i, "").trim();
    const m = /^(.+?) (@|vs?\.?|at) (.+)$/i.exec(clean);
    // "at" joins a game only between two names, such as "BYU Cougars at Georgia Bulldogs".
    const names = (side: string) => teamsIn(side).length > 0 || /^(?:[A-Z][\w.'’&()-]*(?: |$)){2,5}$/.test(side);
    if (!m || /\$/.test(clean) || ![m[1], m[3]].every((side) => /[a-z]{2}/i.test(side)) || (/^at$/i.test(m[2]) && !(names(m[1]) && names(m[3])))) return [];
    return [{ line, event: clean.replace(/ (at) /i, " @ ") }];
  });
  // A parlay's picks sit above their own games, so each game is judged by the lines before it.
  const codes = games.length ? [] : readCodes(lines, text).map((c, i, all) => readCodes([c.line], all.length > 1 ? lines.slice(i ? lines.indexOf(all[i - 1].line) + 1 : 0, lines.indexOf(c.line)).join("\n") : text)[0] ?? c);
  games.push(...codes.map((c) => ({ line: c.line, event: c.event })));
  const blurry = codes.length && /\bparlay\b|\bsgpx?\b/i.test(text) ? lines.filter((l) => l.length < 40 && WHEN.test(l) && /\d{1,2}:\d{2}|\bfinal\b/i.test(l) && !codes.some((c) => c.line === l)) : [];
  const leagueOf = new Map(codes.flatMap((c) => (c.league ? [[c.event, c.league] as const] : [])));
  const events = [...new Set(games.map((g) => g.event))];
  if (events.length) out.event = events.length + blurry.length === 1 ? events[0].slice(0, 120) : `${events.length + blurry.length} games`;
  if (blurry.length) out.notes.push(blurryNote(blurry.length));

  const named = [...new Set(LEAGUE_WORDS.filter(([re]) => re.test(text)).map(([, l]) => l))];
  if (named.length === 1) out.league = named[0];
  else if (codes.length) out.league = codes[0].league ?? majority(teamsIn(text));
  else {
    // City rivals share names across leagues, so take a league only when it clearly leads.
    out.league = majority((events.length ? events : lines).flatMap((l) => teamsIn(l)));
  }

  const other = lines.filter((l) => !blurry.includes(l) && !games.some((g) => g.line === l));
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
    const legs = readLegs(lines, new Map([...games.map((g) => [g.line, g.event] as const), ...blurry.map((l) => [l, UNREAD] as const)]), out.league, leagueOf);
    // Far more than the slip says means the rest of the screen was read too.
    const isMess = Boolean(count) && legs.length > Number(count);
    if (legs.length > 1 && legs.length <= 30 && !isMess) {
      out.legs = legs;
      const blank = legs.filter((l) => !l.event).length;
      if (events.length && blank && !blurry.length) out.notes.push(blurryNote(blank));
      if (named.length !== 1 && legs.some((l) => /^ncaa/.test(l.league))) out.notes.push(COLLEGE_NOTE);
      // A mixed parlay has no single league; the first pick's is as good as any.
      out.league ??= events.length ? legs[0].league : undefined;
    }
    if (count && !isMess && Number(count) !== legs.length) out.notes.push(`The slip says ${count} picks, but ${legs.length} ${legs.length === 1 ? "was" : "were"} found.`);
    if (isMess) out.notes.push("The picks couldn't be told apart, so add them by hand.");
    out.selection = `${count ? `${count}-leg parlay` : "Parlay"}${picks.length && !isMess ? `: ${(legs.length === Number(count) ? legs.map((l) => l.selection) : picks).join(", ")}` : ""}`;
  } else if (picks.length) {
    // Props name the statistic on its own line: "Josh Allen Over 249.5" / "Passing Yards O/U"
    const stat = out.market === "Player prop" && !PROP.test(picks[0]) ? picks.slice(1).find((p) => PROP.test(p)) : undefined;
    out.selection = stat ? `${picks[0]}, ${stat}` : picks[0];
  }
  // "1st Half Spread" is a different bet from the full game's.
  const part = parlay ? undefined : other.map(strip).find((l) => PART.test(l));
  if (part && out.selection && !out.selection.includes(part)) out.selection = `${out.selection} (${part})`;
  if (out.selection && out.selection.length > 120) out.selection = `${out.selection.slice(0, 119)}…`;

  if (/^place bet\b/im.test(raw)) out.notes.push("This slip hasn't been placed yet. Only save it once your sportsbook takes the bet.");
  if (wagers > 1) out.notes.push("This looks like more than one bet. Paste them one at a time.");
  if (/cashed out/i.test(text)) out.notes.push("This bet looks cashed out, which the tracker can't record exactly.");
  if (/\b(bonus|free) bet\b/i.test(text)) out.notes.push("This looks like a bonus bet. If it lost, the tracker would count the stake as your own money.");
  return listMissing(out);
}
