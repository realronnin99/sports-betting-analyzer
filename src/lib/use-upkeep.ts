"use client";

import { useEffect, useRef } from "react";
import { patchBet, saveSettled } from "./bet-store";
import { leaguesNeeded, priceUpdate } from "./closing";
import type { Bet, GameDetail, LeagueId } from "./types";
import { useSettle } from "./use-settle";
import { announceWins } from "./wins";

export interface Upkeep {
  /** Final scores are available. */
  settle: boolean;
  /** Real prices are available. */
  prices: boolean;
}

const WORD = { won: "won", lost: "lost", push: "push", pending: "open" } as const;

async function loadPrices(league: LeagueId): Promise<GameDetail[]> {
  try {
    const response = await fetch(`/api/prices?${new URLSearchParams({ league })}`);
    return response.ok ? ((await response.json()) as { games: GameDetail[] }).games : [];
  } catch {
    return [];
  }
}

/** Keeps saved bets current: results, start times and closing prices. */
export function useUpkeep({ settle, prices }: Upkeep, bets: Bet[] | null, onMessage: (text: string) => void) {
  useSettle(settle, bets, (settled) => {
    const saved = settled.filter(saveSettled).filter((b) => b.result !== "pending");
    announceWins(saved);
    if (saved.length) onMessage(`Results are in: ${saved.map((b) => `${b.selection} ${WORD[b.result]}`).join(", ")}.`);
    else if (settled.some((b) => b.result !== "pending")) onMessage("This browser refused to save new results. Private browsing or full storage can cause this.");
  });
  const loaded = useRef(new Map<LeagueId, Promise<GameDetail[]>>());
  useEffect(() => {
    if (!prices || !bets) return;
    let current = true;
    const now = Date.now();
    for (const league of leaguesNeeded(bets, now)) {
      // Asked for once per visit.
      if (!loaded.current.has(league)) loaded.current.set(league, loadPrices(league));
      loaded.current.get(league)!.then((games) => {
        if (!current) return;
        for (const bet of bets) {
          const patch = bet.league === league ? priceUpdate(bet, games, now) : null;
          if (patch) patchBet(bet.id, patch);
        }
      });
    }
    return () => { current = false; };
  }, [prices, bets]);
}
