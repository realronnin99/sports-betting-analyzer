/** Domain types shared by every data source. Adapters must map vendor payloads into these. */

export const LEAGUE_IDS = ["nfl", "nba", "mlb", "nhl", "ncaaf", "ncaab", "wnba", "mma"] as const;
export type LeagueId = (typeof LEAGUE_IDS)[number];

export interface Team {
  id: string;
  league: LeagueId;
  name: string;
  abbr: string;
}

export interface Game {
  id: string;
  league: LeagueId;
  /** ISO 8601, UTC */
  startsAt: string;
  home: Team;
  away: Team;
}

/** One completed game from a single team's point of view. Most recent first. */
export interface TeamGameLog {
  date: string;
  opponent: string;
  isHome: boolean;
  pointsFor: number;
  pointsAgainst: number;
  /** Spread for this team at close: -3.5 means favored by 3.5. */
  closingSpread?: number;
  closingTotal?: number;
}

/** All prices are American odds. Any market may be missing at a given book. */
export interface BookOdds {
  bookId: string;
  bookName: string;
  moneyline?: { home: number; away: number };
  /** homeLine is the home team's spread; the away line is its negative. */
  spread?: { homeLine: number; home: number; away: number };
  total?: { line: number; over: number; under: number };
}

export interface GameDetail {
  game: Game;
  odds: BookOdds[];
  /** The same game's prices at the previous daily check, when known. */
  previous?: BookOdds[];
  homeLog: TeamGameLog[];
  awayLog: TeamGameLog[];
  /** For a game without prices: when they're checked next, if that's before it starts. */
  pricesDue?: string;
  /** One of several pairings that depend on earlier results, so it may never be played. */
  isPossible?: boolean;
  /** When real prices were last checked; simulated sources leave this out. */
  pricesAt?: string;
  /** Sportsbooks whose prices came, at least partly, from the second feed, and when that was checked. */
  more?: { books: string[]; at: string };
}

export interface Player {
  id: string;
  name: string;
  /** Empty when the source doesn't say. */
  position: string;
  team?: Team;
}

/** "count" = small whole numbers (strikeouts, points); "continuous" = yardage. */
export type StatKind = "count" | "continuous";

export interface PlayerGameLog {
  date: string;
  opponent: string;
  isHome: boolean;
  value: number;
}

export interface PropBookOdds {
  bookId: string;
  bookName: string;
  line: number;
  over: number;
  under: number;
}

/** One book's other lines, as [line, over price, under price]. For a spread, home and away take the place of over and under. */
export interface LineAlts {
  bookName: string;
  lines: [number, number | null, number | null][];
}

export interface PropMarket {
  id: string;
  game: Game;
  player: Player;
  stat: string;
  kind: StatKind;
  /** Most recent first. */
  log: PlayerGameLog[];
  odds: PropBookOdds[];
  /** Lines besides each book's main one, when the source has them. */
  alts?: LineAlts[];
}

/** Lines for a game besides the main ones. Spreads are written from the home side. */
export interface GameLines {
  spread: LineAlts[];
  total: LineAlts[];
  /** More books' prices on who wins; `a` is the home side. */
  win?: { bookId: string; bookName: string; a: number; b: number }[];
  /** When they were downloaded; simulated sources leave this out. */
  at?: string;
}

export type BetResult = "pending" | "won" | "lost" | "push";
export const BET_MARKETS = ["Moneyline", "Spread", "Total", "Player prop", "Parlay", "Other"] as const;
export type BetMarket = (typeof BET_MARKETS)[number];

/** One pick inside a parlay. */
export interface BetLeg {
  league: LeagueId;
  /** Empty when unknown; the pick then has to be settled by hand. */
  event: string;
  market: BetMarket;
  selection: string;
  result: BetResult;
}

export interface Bet {
  id: string;
  league: LeagueId;
  event: string;
  market: BetMarket;
  selection: string;
  book: string;
  odds: number;
  stake: number;
  result: BetResult;
  /** ISO timestamps */
  placedAt: string;
  settledAt?: string;
  /** A parlay's picks. */
  legs?: BetLeg[];
  /** Last change on any device; decides which copy wins when syncing. */
  updatedAt?: string;
  /** When the game starts, if known. */
  startsAt?: string;
  /** Who set the result. A result reopened by the person stays theirs to set. */
  settledBy?: "app" | "you";
  /** Price at close, used for closing line value. */
  closingOdds?: number;
  /** Set when the app filled in the closing price. One typed by the person is never replaced. */
  closingBy?: "app";
  /** True when the bet was started from a simulated price. */
  fromSampleData?: boolean;
  /** Placed with a sportsbook's bonus: `stake` is the bonus, which isn't paid back and wasn't theirs to lose. */
  isBonus?: boolean;
}
