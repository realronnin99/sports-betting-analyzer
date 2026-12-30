"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { settleBets, type GameResult } from "./results";
import type { Bet, LeagueId } from "./types";

async function loadDay(league: LeagueId, day: string): Promise<GameResult[] | null> {
  try {
    const response = await fetch(`/api/results?${new URLSearchParams({ league, day })}`);
    return response.ok ? ((await response.json()) as { games: GameResult[] }).games : null;
  } catch {
    return null;
  }
}

/** Looks up final scores for open bets and hands back the ones that changed. */
export function useSettle(enabled: boolean, bets: Bet[] | null, onSettled: (changed: Bet[]) => void) {
  const checked = useRef(new Map<string, Promise<GameResult[] | null>>());
  const report = useEffectEvent(onSettled);
  useEffect(() => {
    if (!enabled || !bets?.length) return;
    let current = true;
    const load = (league: LeagueId, day: string) => {
      const key = `${league}|${day}`;
      // Each day is asked for once per visit, even when it fails.
      if (!checked.current.has(key)) checked.current.set(key, loadDay(league, day));
      return checked.current.get(key)!;
    };
    settleBets(bets, Date.now(), load).then((changed) => {
      if (current && changed.length) report(changed);
    });
    return () => { current = false; };
  }, [enabled, bets]);
}
