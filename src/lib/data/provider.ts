import type { GameResult } from "../results";
import type { GameDetail, LeagueId, PlayerGameLog, PropMarket } from "../types";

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
  /** Finished games on one sports day, for settling tracked bets. */
  results?(league: LeagueId, day: string): Promise<GameResult[]>;
  /** When a league's player props were last downloaded. */
  propsUpdatedAt?(league: LeagueId): Promise<string>;
}
