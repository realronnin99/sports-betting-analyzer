import type { GameDetail, LeagueId, PropMarket } from "../types";

export interface ProviderInfo {
  name: string;
  /**
   * Drives every "sample data" label in the interface. Only set this to false
   * in an adapter whose numbers all come from a real feed.
   */
  isSimulated: boolean;
}

/** The only contract between the interface and a data source. */
export interface SportsDataProvider {
  info: ProviderInfo;
  /** Upcoming games, soonest first. */
  listGames(league?: LeagueId): Promise<GameDetail[]>;
  getGame(id: string): Promise<GameDetail | null>;
  listProps(filter?: { league?: LeagueId; gameId?: string }): Promise<PropMarket[]>;
  getProp(id: string): Promise<PropMarket | null>;
}
