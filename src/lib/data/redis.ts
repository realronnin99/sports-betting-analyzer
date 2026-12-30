/** Upstash Redis through its web API. Vercel sets these names when the database is connected. */
const url = () => process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
export const hasStorage = () => Boolean(url() && token());

export async function command(...args: (string | number)[]): Promise<unknown> {
  const response = await fetch(url()!, {
    method: "POST", headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(args), cache: "no-store", signal: AbortSignal.timeout(8_000),
  });
  const body = (await response.json().catch(() => null)) as { result?: unknown } | null;
  if (!response.ok || !body || !("result" in body)) throw new Error(`Storage answered ${response.status}`);
  return body.result;
}
