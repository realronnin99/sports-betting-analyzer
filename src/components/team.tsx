import { badgeText, barColors, inkFor, type TeamColors } from "@/lib/color";
import { pct } from "@/lib/format";

/** A two-color tile with the team's abbreviation. The full name should always be nearby. */
export function TeamBadge({ abbr, colors, large = false }: { abbr: string; colors: TeamColors | null; large?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center font-bold ${large ? "size-14 rounded-xl border-[3px] text-base" : "size-9 rounded-lg border-2 text-[11px]"} ${colors ? "" : "border-line bg-raised text-muted"}`}
      style={colors ? { backgroundColor: colors[0], borderColor: colors[1], color: inkFor(colors) } : undefined}>
      {badgeText(abbr)}
    </span>
  );
}

interface Side {
  name: string;
  colors: TeamColors | null;
}

/** Both teams' chances to win, split across one bar. */
export function WinBar({ away, home, homeChance }: { away: Side; home: Side; homeChance: number }) {
  const [a, h] = barColors(away.colors, home.colors);
  return (
    <div role="img" aria-label={`Chance to win the game: ${away.name} ${pct(1 - homeChance)}, ${home.name} ${pct(homeChance)}`} className="flex h-2.5 gap-0.5">
      <span className="rounded-l-full" style={{ width: `${(1 - homeChance) * 100}%`, backgroundColor: a }} />
      <span className="flex-1 rounded-r-full" style={{ backgroundColor: h }} />
    </div>
  );
}

/** A faint wash of both teams' colors for the card behind a matchup. */
export function matchupTint(away: TeamColors | null, home: TeamColors | null): React.CSSProperties | undefined {
  if (!away && !home) return undefined;
  const [a, h] = barColors(away, home);
  const soft = (c: string) => `color-mix(in oklab, ${c} 14%, transparent)`;
  return { backgroundImage: `linear-gradient(100deg, ${soft(a)}, transparent 48%, transparent 52%, ${soft(h)})` };
}
