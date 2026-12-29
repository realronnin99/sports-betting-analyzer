"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Eastern time in the server HTML, then the visitor's own time zone. */
export function LocalTime({ iso }: { iso: string }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const text = new Date(iso).toLocaleString("en-US", {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
    timeZone: mounted ? undefined : "America/New_York",
  });
  return <time dateTime={iso}>{text}</time>;
}
