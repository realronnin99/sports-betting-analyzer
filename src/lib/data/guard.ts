/** Limits for public endpoints. Kept in this server's memory, so checking costs nothing. */
const WINDOW_MS = 60_000;
const MAX_ADDRESSES = 5_000;
let windowId = 0;
let counts = new Map<string, number>();

/** On the host, the first address is set by the host itself, so visitors can't fake it. */
export const addressOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";

export function isFlooding(address: string, perMinute: number, now = Date.now()): boolean {
  const current = Math.floor(now / WINDOW_MS);
  if (current !== windowId || counts.size > MAX_ADDRESSES) {
    windowId = current;
    counts = new Map();
  }
  const count = (counts.get(address) ?? 0) + 1;
  counts.set(address, count);
  return count > perMinute;
}

export const tooMany = () => Response.json({ error: "Too many requests. Wait a minute." }, { status: 429, headers: { "Retry-After": "60" } });

/** Reads JSON without trusting the stated length. Null when it's too long or isn't JSON. */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > maxBytes || !request.body) return null;
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    return null;
  }
}
