import { after, connection } from "next/server";
import { withMoreBooks } from "../more-books";
import type { GameDetail, GameLines, LeagueId } from "../types";
import { getProvider } from "./index";

/** Use in pages: waits for a real visit, so games and dates are never frozen at build time. */
export async function getRequestProvider() {
  await connection();
  return getProvider();
}

/** Null when they couldn't be loaded, so a page can keep its other leagues in reach. */
export async function listGamesOrNull(league?: LeagueId): Promise<GameDetail[] | null> {
  const provider = await getRequestProvider();
  return provider.listGames(league).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : "Games request failed");
    return null;
  });
}

/** The first visit of the day may have to wait for a download, and the other prices shouldn't. */
const MORE_BOOKS_MS = 4_000;

/** Adds the sportsbooks that only the second feed covers. Without them, games keep the prices they have. */
export async function addMoreBooks(games: GameDetail[]): Promise<GameDetail[]> {
  const provider = await getRequestProvider();
  const leagues = [...new Set(games.map((d) => d.game.league))];
  const lines = await Promise.all(leagues.map(async (league) => {
    const load = Promise.resolve(provider.gameLines?.(league)).catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : "More sportsbooks request failed");
      return undefined;
    });
    // Lets a slow download finish, so the next visit has it.
    after(() => load.then(() => undefined));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), MORE_BOOKS_MS); });
    return Promise.race([load, late]).finally(() => clearTimeout(timer));
  }));
  const byGame = new Map<string, GameLines>(lines.flatMap((m) => (m ? [...m] : [])));
  return games.map((d) => withMoreBooks(d, byGame.get(d.game.id)));
}
