import { STATUSES, type Injury, type InjuryReport, type Practice } from "../../injuries";
import type { Game } from "../../types";
import { onceEverywhere } from "./once";
import { restAfterFailure } from "./rest";
import { sharedCopy } from "./shared-copy";

/**
 * The teams' official NFL injury reports, collected daily by nflverse.
 * The data is licensed CC BY 4.0, so pages that use it must credit it.
 */
const FILES = "https://github.com/nflverse/nflverse-data/releases/download/injuries";
const DAY = 86_400_000;

interface Row extends Injury { week: number }
interface Season { updatedAt: string | null; rows: Row[] }

/** Splits CSV text. Fields may be quoted and hold commas, but not line breaks. */
const fields = (line: string) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1]?.replaceAll('""', '"') ?? m[2]).trim());

const PRACTICE: [string, Practice][] = [["did not", "missed"], ["limited", "limited"], ["full", "full"]];

/** Keeps the two latest weeks, which is all any upcoming game can need. */
export function parseInjuries(csv: string): Row[] {
  const [head, ...lines] = csv.split(/\r?\n/).filter(Boolean);
  const names = fields(head ?? "");
  for (const needed of ["week", "team", "full_name", "report_status", "practice_status"]) if (!names.includes(needed)) throw new Error(`The injury file has no ${needed}`);
  const rows = lines.flatMap((line): Row[] => {
    const cells = fields(line);
    const get = (name: string) => cells[names.indexOf(name)] ?? "";
    const [week, team, player] = [Number(get("week")), get("team"), get("full_name")];
    if (!Number.isInteger(week) || week < 1 || !team || !player) return [];
    const reason = (get("report_primary_injury") || get("practice_primary_injury")).replace(/^not injury related\s*-?\s*/i, "");
    const practice = get("practice_status").toLowerCase();
    return [{
      week, player, position: get("position"), team: team === "LA" ? "LAR" : team,
      reason: reason === "resting player" ? "Rest" : reason.charAt(0).toUpperCase() + reason.slice(1),
      status: STATUSES.find((s) => s === get("report_status")) ?? null,
      practice: PRACTICE.find(([start]) => practice.startsWith(start))?.[1] ?? null,
    }];
  });
  const latest = rows.reduce((max, r) => Math.max(max, r.week), 0);
  return rows.filter((r) => r.week >= latest - 1);
}

/** The season and week a game belongs to. Weeks start on the Tuesday after Labor Day, and the playoffs count on from 19. */
export function nflWeek(startsAt: string): { season: number; week: number } | null {
  // Kickoffs are never between midnight and 5 AM Eastern, so this keeps late games on their own day.
  const at = Date.parse(startsAt) - 5 * 3_600_000;
  const day = new Date(at);
  const season = day.getUTCMonth() < 6 ? day.getUTCFullYear() - 1 : day.getUTCFullYear();
  const firstMonday = 1 + ((8 - new Date(Date.UTC(season, 8, 1)).getUTCDay()) % 7);
  const week = Math.floor((at - Date.UTC(season, 8, firstMonday + 1)) / (7 * DAY)) + 1;
  // The Super Bowl comes after a week off, and the file calls it week 22.
  return week < 1 || week > 23 || week === 22 ? null : { season, week: week === 23 ? 22 : week };
}

async function download(season: number): Promise<Season> {
  const response = await fetch(`${FILES}/injuries_${season}.csv`, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
  // A season's file appears with its first report.
  if (response.status === 404) return { updatedAt: null, rows: [] };
  if (!response.ok) throw new Error(`Injury reports answered ${response.status}`);
  const changed = Date.parse(response.headers.get("last-modified") ?? "");
  return { updatedAt: Number.isNaN(changed) ? null : new Date(changed).toISOString(), rows: parseInjuries(await response.text()) };
}

/** The hour is part of the key, so a new report shows up within the hour. */
const cached = sharedCopy("injuries-v1", 2 * 3_600, (season: number, hour: string) => { void hour; return download(season); });

/** The reports for one game's week, or null when none could exist. */
export async function loadInjuries(game: Game, now = Date.now()): Promise<InjuryReport | null> {
  const when = game.league === "nfl" ? nflWeek(game.startsAt) : null;
  if (!when) return null;
  const hour = new Date(now).toISOString().slice(0, 13);
  const { rows, updatedAt } = await restAfterFailure("injuries", () => onceEverywhere(`injuries ${when.season} ${hour}`, () => cached(when.season, hour), { isPaid: false }));
  const teams: InjuryReport["teams"] = {};
  for (const { week, ...injury } of rows) if (week === when.week && (injury.team === game.home.abbr || injury.team === game.away.abbr)) (teams[injury.team] ??= []).push(injury);
  return { teams, updatedAt };
}
