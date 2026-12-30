import { addProven, canProve, createProven, loadProven, removeProven } from "@/lib/data/proven";
import { isTooFast } from "@/lib/data/sync-storage";
import { isRecordId, readLock, readName } from "@/lib/proven";

/** Proven records: the server stamps, checks and grades every pick, so none can be backdated or changed. */
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status: number) => reply({ error }, status);

async function handle(request: Request, action: (id: string, key: string, body: Record<string, unknown>) => Promise<Response>): Promise<Response> {
  if (!canProve()) return fail("Records aren't available", 404);
  if (Number(request.headers.get("content-length")) > 5_000) return fail("Too large", 413);
  try {
    if (await isTooFast(request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown")) return fail("Too many requests. Wait a minute.", 429);
    const body: unknown = request.method === "GET" || request.method === "DELETE" ? null : await request.json().catch(() => null);
    return await action(request.headers.get("x-record-id") ?? "", request.headers.get("x-record-key") ?? "", (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>);
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Record failed");
    return fail("Records can't be reached right now. Try again in a minute.", 502);
  }
}

export const GET = (request: Request) => handle(request, async (id) => {
  const record = isRecordId(id) ? await loadProven(id, Date.now()) : null;
  return record ? reply(record) : fail("This record no longer exists.", 404);
});

export const POST = (request: Request) => handle(request, async (_id, _key, body) => {
  const name = readName(body.name);
  return name ? reply(await createProven(name, Date.now())) : fail("Enter a name of up to 24 letters.", 400);
});

export const PUT = (request: Request) => handle(request, async (id, key, body) => {
  const lock = readLock(body);
  if (!isRecordId(id) || !lock) return fail("Bad request", 400);
  const result = await addProven(id, key, lock, Date.now());
  return "error" in result ? fail(result.error, result.status) : reply(result);
});

export const DELETE = (request: Request) => handle(request, async (id, key) => {
  const problem = isRecordId(id) ? await removeProven(id, key) : null;
  return problem ? fail(problem.error, problem.status) : reply({});
});
