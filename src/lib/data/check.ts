import { pricePick, type CheckPick, type PickPrice } from "../slip-check";
import type { LeagueId } from "../types";
import type { SportsDataProvider } from "./provider";

/** Prices picks from the same daily checks the Odds and Props pages use, so it costs no extra allowance. */
export async function checkPicks(provider: SportsDataProvider, picks: CheckPick[], now: number): Promise<PickPrice[]> {
  const unique = (list: CheckPick[]): LeagueId[] => [...new Set(list.map((p) => p.league))];
  const isProp = (p: CheckPick) => p.market === "Player prop";
  // A league that can't be loaded must not look like one without the game.
  const lined = unique(picks.filter((p) => p.market === "Spread" || p.market === "Total"));
  const [games, props, lines] = await Promise.all([
    Promise.all(unique(picks.filter((p) => !isProp(p))).map((l) => provider.listGames(l))),
    Promise.all((provider.info.hasProps ? unique(picks.filter(isProp)) : []).map(async (league) => {
      const list = await provider.listProps({ league });
      return { league, list, at: list.length ? await provider.propsUpdatedAt?.(league) : undefined };
    })),
    // Main lines are enough when the others can't be loaded.
    Promise.all(lined.map((l) => provider.gameLines?.(l).catch(() => null))),
  ]);
  const more = new Map(lines.flatMap((m) => (m ? [...m] : [])));
  return picks.map((p) => {
    const own = props.find((x) => x.league === p.league);
    return pricePick(p, games.flat(), own?.list ?? [], now, own?.at, more);
  });
}
