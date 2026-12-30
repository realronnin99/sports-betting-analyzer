"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseShared, type SharedBet } from "./shared-bet";

const subscribe = (changed: () => void) => {
  addEventListener("hashchange", changed);
  return () => removeEventListener("hashchange", changed);
};

/** The bet in this page's link: undefined until the browser has it, null when there isn't one. */
export function useSharedBet(): { code: string; bet: SharedBet | null } | undefined {
  const code = useSyncExternalStore(subscribe, () => location.hash, () => undefined);
  return useMemo(() => (code === undefined ? undefined : { code, bet: parseShared(code) }), [code]);
}
