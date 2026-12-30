import { isSyncAvailable, isTooFast, readCopy, removeCopy, writeCopy } from "@/lib/data/sync-storage";

/** Stores a locked copy of someone's bets. Only their devices hold the code that opens it. */
const MAX_LENGTH = 700_000;
const fail = (error: string, status: number) => Response.json({ error }, { status });

async function handle(request: Request, action: (id: string) => Promise<Response>): Promise<Response> {
  const id = request.headers.get("x-sync-id") ?? "";
  if (!isSyncAvailable()) return fail("Sync isn't set up", 404);
  if (!/^[0-9a-f]{64}$/.test(id)) return fail("Bad request", 400);
  try {
    if (await isTooFast(request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown")) return fail("Too many requests", 429);
    return await action(id);
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Sync failed");
    return fail("Sync storage is unavailable", 502);
  }
}

export const GET = (request: Request) => handle(request, async (id) => Response.json(await readCopy(id), { headers: { "Cache-Control": "no-store" } }));

export const PUT = (request: Request) => handle(request, async (id) => {
  if (Number(request.headers.get("content-length")) > MAX_LENGTH + 1000) return fail("Too large", 413);
  const body = (await request.json().catch(() => null)) as { version?: unknown; data?: unknown } | null;
  const { version, data } = body ?? {};
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 0 || typeof data !== "string" || !/^[A-Za-z0-9+/]+=*$/.test(data)) return fail("Bad request", 400);
  if (data.length > MAX_LENGTH) return fail("Too large", 413);
  return (await writeCopy(id, version, data)) ? Response.json({ version: version + 1 }) : fail("Changed elsewhere", 409);
});

export const DELETE = (request: Request) => handle(request, async (id) => {
  await removeCopy(id);
  return Response.json({ version: 0 });
});
