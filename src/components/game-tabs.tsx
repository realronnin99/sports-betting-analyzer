"use client";

import { useSearchParams } from "next/navigation";

/** Switches between a game's odds and its player props. The choice is kept in the address, so going back returns to it. */
export function GameTabs({ game, players, count, playersFirst }: { game: React.ReactNode; players: React.ReactNode; count: number; playersFirst: boolean }) {
  const asked = useSearchParams().get("tab");
  const tab = asked === "players" || asked === "game" ? asked : playersFirst ? "players" : "game";
  const show = (id: "game" | "players") => window.history.replaceState(null, "", `?tab=${id}`);
  return (
    <>
      <div role="group" aria-label="Show" className="mt-6 grid grid-cols-2 rounded-xl border border-line bg-card p-1 sm:max-w-sm">
        {([["game", "Game"], ["players", `Players (${count})`]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => show(id)}
            className={`min-h-11 cursor-pointer rounded-lg text-sm font-medium ${tab === id ? "bg-accent-soft text-accent" : "text-muted hover:text-ink"}`}>{label}</button>
        ))}
      </div>
      {tab === "game" ? game : players}
    </>
  );
}
