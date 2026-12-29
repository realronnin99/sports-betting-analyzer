import type { SportsDataProvider } from "./provider";
import { liveProvider } from "./live/provider";
import { sampleProvider } from "./sample/provider";

/** Register new adapters here, then select one with the DATA_PROVIDER variable. */
const PROVIDERS: Record<string, SportsDataProvider> = {
  sample: sampleProvider,
  live: liveProvider,
};

/** Fails loudly on a bad setting: never falls back to simulated data silently. */
export function resolveProvider(id: string | undefined): SportsDataProvider {
  const key = id || "sample";
  if (!Object.hasOwn(PROVIDERS, key)) {
    throw new Error(`Unknown DATA_PROVIDER "${key}". Available: ${Object.keys(PROVIDERS).join(", ")}`);
  }
  return PROVIDERS[key];
}

export const getProvider = () => resolveProvider(process.env.DATA_PROVIDER);
