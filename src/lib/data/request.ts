import { connection } from "next/server";
import type { GameDetail, LeagueId } from "../types";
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
