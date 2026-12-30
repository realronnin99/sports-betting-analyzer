import { unstable_cache } from "next/cache";
import type { Usage } from "../provider";
import { obj } from "./props-api";

/** Both lookups are free. Only the numbers are kept: the second reply also holds account details. */
async function oddsUsage(): Promise<Usage> {
  const usage: Usage = { name: "Odds", used: null, limit: null };
  const key = process.env.ODDS_API_KEY;
  if (!key) return usage;
  const response = await fetch(`https://api.the-odds-api.com/v4/sports?${new URLSearchParams({ apiKey: key })}`, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
  const read = (name: string) => { const text = response.headers.get(name); return text && Number.isFinite(Number(text)) ? Number(text) : null; };
  const [used, left] = [read("x-requests-used"), read("x-requests-remaining")];
  return used === null || left === null ? usage : { ...usage, used, limit: used + left };
}

async function propsUsage(): Promise<Usage> {
  const usage: Usage = { name: "Player props and results", used: null, limit: null };
  const key = process.env.SPORTSGAMEODDS_API_KEY?.trim();
  if (!key) return usage;
  const response = await fetch("https://api.sportsgameodds.com/v2/account/usage", { headers: { "x-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(8_000) });
  const month = obj(obj(obj(obj(response.ok ? await response.json() : null).data).rateLimits)["per-month"]);
  const [used, limit] = [month["current-entities"], month["max-entities"]];
  return typeof used === "number" ? { ...usage, used, limit: typeof limit === "number" ? limit : null } : usage;
}

/** Saved for five minutes, so reloading the page can't flood either service. */
export const loadUsage = unstable_cache(async (): Promise<Usage[]> => {
  const [odds, props] = await Promise.allSettled([oddsUsage(), propsUsage()]);
  // Never log the errors themselves: one address contains a key.
  return [
    odds.status === "fulfilled" ? odds.value : { name: "Odds", used: null, limit: null },
    props.status === "fulfilled" ? props.value : { name: "Player props and results", used: null, limit: null },
  ];
}, ["usage-v1"], { revalidate: 300 });
