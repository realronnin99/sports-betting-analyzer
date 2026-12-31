import type { MarketKey } from "../market";
import type { GameResult } from "../results";
import type { InjuryReport } from "../injuries";
import type { Game, GameDetail, GameLines, LeagueId, PlayerGameLog, PropMarket } from "../types";

export interface ProviderInfo {
  name: string;
  /**
   * Drives every "sample data" label in the interface. Only set this to false
   * in an adapter whose numbers all come from a real feed.
   */
  isSimulated: boolean;
  /** Hides the player props pages when the source has none. */
  hasProps: boolean;
}

export interface DataStatus {
  /** When prices were last checked, or null when there are none. */
  updatedAt: string | null;
  /** Leagues that couldn't be loaded. */
  failed: LeagueId[];
}

/** Null when it couldn't be read. */
export interface Usage {
  name: string;
  used: number | null;
  limit: number | null;
}

/** The only contract between the interface and a data source. */
export interface SportsDataProvider {
  info: ProviderInfo;
  /** Upcoming games, soonest first. */
  listGames(league?: LeagueId): Promise<GameDetail[]>;
  getGame(id: string): Promise<GameDetail | null>;
  listProps(filter?: { league?: LeagueId; gameId?: string }): Promise<PropMarket[]>;
  getProp(id: string): Promise<PropMarket | null>;
  /** Freshness of real data; simulated sources leave this out. */
  status?(): Promise<DataStatus>;
  /** A prop's recent results, most recent first. Left out when they come with the prop itself. */
  playerLog?(propId: string): Promise<PlayerGameLog[]>;
  /** When the next price check for a league is due. */
  nextPriceCheck?(league: LeagueId): Promise<string>;
  /** The last prices seen before each game, including games that have since started. */
  pregamePrices?(league: LeagueId): Promise<GameDetail[]>;
  /** Fresh prices for one league just before its games, or null when the allowance has none to spare. */
  closingPrices?(league: LeagueId, markets: MarketKey[]): Promise<GameDetail[] | null>;
  /** How much of each data plan is used, for the app's owner. */
  usage?(): Promise<Usage[]>;
  /** Finished games on one sports day, for settling tracked bets. */
  results?(league: LeagueId, day: string): Promise<GameResult[]>;
  /** A league's spreads and totals besides the main ones, by game id. */
  gameLines?(league: LeagueId): Promise<Map<string, GameLines>>;
  /** The teams' injury reports for one game, or null when the source has none for it. */
  injuries?(game: Game): Promise<InjuryReport | null>;
  /** When a league's player props were last downloaded. */
  propsUpdatedAt?(league: LeagueId): Promise<string>;
}
