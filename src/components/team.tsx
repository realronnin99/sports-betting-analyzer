import { badgeText, inkOn, teamColor, tooSimilar } from "@/lib/team-colors";
import { pct } from "@/lib/format";
import type { LeagueId, Team } from "@/lib/types";

/** A colored tile with the team's abbreviation. The full name should always be nearby. */
export function TeamBadge({ league, abbr, large = false }: { league: LeagueId; abbr: string; large?: boolean }) {
  const color = teamColor(league, abbr);
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center font-bold ${large ? "size-14 rounded-xl text-base" : "size-9 rounded-lg text-[11px]"} ${color ? "" : "bg-raised text-muted"}`}
      style={color ? { backgroundColor: color, color: inkOn(color) } : undefined}>
      {badgeText(abbr)}
    </span>
  );
}

/** Both teams' chances to win, split across one bar. */
export function WinBar({ away, home, homeChance }: { away: Team; home: Team; homeChance: number }) {
  const a = teamColor(away.league, away.abbr) ?? "var(--color-mark-off)";
  const h = teamColor(home.league, home.abbr) ?? "var(--color-accent)";
  const same = a.startsWith("#") && h.startsWith("#") && tooSimilar(a, h);
  return (
    <div role="img" aria-label={`Market win chance: ${away.name} ${pct(1 - homeChance)}, ${home.name} ${pct(homeChance)}`} className="flex h-2 gap-0.5">
      <span className="rounded-l-full" style={{ width: `${(1 - homeChance) * 100}%`, backgroundColor: same ? "var(--color-mark-off)" : a }} />
      <span className="flex-1 rounded-r-full" style={{ backgroundColor: h }} />
    </div>
  );
}
