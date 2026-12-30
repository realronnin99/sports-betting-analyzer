import { connection } from "next/server";
import { getProvider } from "@/lib/data";
import { command, hasStorage } from "@/lib/data/redis";

interface Health {
  ok: boolean;
  odds: "ok" | "down";
  failedLeagues: string[];
  pricesAt: string | null;
  storage: "ok" | "down" | "not set up";
}

const FRESH_MS = 60_000;
let recent: { at: number; health: Health } | null = null;

async function check(): Promise<Health> {
  const provider = getProvider();
  const [status, storage] = await Promise.all([
    // Sample data has no status, and never fails.
    provider.status ? provider.status().catch(() => null) : { updatedAt: null, failed: [] },
    hasStorage() ? command("PING").then(() => "ok" as const, () => "down" as const) : "not set up" as const,
  ]);
  return { ok: status !== null && storage !== "down", odds: status ? "ok" : "down", failedLeagues: status?.failed ?? [], pricesAt: status?.updatedAt ?? null, storage };
}

/** For an uptime monitor: answers 503 when prices or storage aren't working. Remembered for a minute, so calling it often costs nothing. */
export async function GET() {
  await connection();
  if (!recent || Date.now() - recent.at > FRESH_MS) recent = { at: Date.now(), health: await check() };
  return Response.json(recent.health, { status: recent.health.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
