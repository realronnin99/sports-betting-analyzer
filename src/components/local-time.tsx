"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Eastern time in the server HTML, then undefined, which means the visitor's own time zone. */
export const useTimeZone = () => useSyncExternalStore(subscribe, () => undefined, () => "America/New_York");

export function LocalTime({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  const text = new Date(iso).toLocaleString("en-US", {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short", timeZone,
  });
  return <time dateTime={iso}>{text}</time>;
}
