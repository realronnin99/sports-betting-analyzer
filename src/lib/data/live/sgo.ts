import type { LeagueId } from "../../types";

export function propsKey(): string {
  const key = process.env.SPORTSGAMEODDS_API_KEY?.trim();
  if (!key) throw new Error("SPORTSGAMEODDS_API_KEY is not set");
  return key;
}

/** One request to SportsGameOdds. Refusals are returned, so callers can try something simpler. */
export async function requestEvents(league: LeagueId, key: string, query: Record<string, string>) {
  try {
    const response = await fetch(`https://api.sportsgameodds.com/v2/events?${new URLSearchParams(query)}`, {
      headers: { "x-api-key": key },
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    if (response.ok) return { status: response.status, body: (await response.json()) as unknown, reason: "" };
    const failure = (await response.json().catch(() => null)) as { error?: unknown } | null;
    // The vendor explains refusals here. Shown to people, so never let it carry the key.
    const reason = typeof failure?.error === "string" ? failure.error.replaceAll(key, "[key]").slice(0, 200) : "";
    return { status: response.status, body: null, reason };
  } catch (cause) {
    throw new Error(`SportsGameOdds could not be read for ${league} (${cause instanceof Error ? cause.name : "unknown"})`);
  }
}

export function eventsOrThrow(league: LeagueId, result: Awaited<ReturnType<typeof requestEvents>>): unknown[] {
  if (result.status !== 200) {
    throw new Error(`SportsGameOdds answered ${result.status} for ${league}${result.reason ? `: ${result.reason}` : ""}`);
  }
  const data = (result.body as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) throw new Error(`SportsGameOdds sent an unexpected response for ${league}`);
  return data;
}
