import type { GameDetail } from "@/lib/types";
import { LocalTime } from "./local-time";

const HOUR = 3_600_000;
const names = new Intl.ListFormat("en-US");

/**
 * Says when prices are from once they're more than a day old. The top bar only
 * shows the newest. With `more`, also points out sportsbooks checked much earlier or later.
 */
export function PriceAge({ at, more, className }: { at?: string; more?: GameDetail["more"]; className?: string }) {
  if (!at) return null;
  const isOld = new Date().getTime() - Date.parse(at) > 24 * HOUR;
  const isApart = more && Math.abs(Date.parse(more.at) - Date.parse(at)) > 6 * HOUR;
  if (!isOld && !isApart) return null;
  return (
    <p className={`text-xs ${isOld ? "text-warn" : "text-muted"} ${className ?? ""}`}>
      Prices from <LocalTime iso={at} />{isApart ? <>, but {names.format(more.books)} from <LocalTime iso={more.at} /></> : null}
    </p>
  );
}
