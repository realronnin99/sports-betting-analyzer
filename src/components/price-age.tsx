import { LocalTime } from "./local-time";

const DAY = 86_400_000;

/** Says when prices are from once they're more than a day old. The top bar only shows the newest. */
export function PriceAge({ at, className }: { at?: string; className?: string }) {
  return at && new Date().getTime() - Date.parse(at) > DAY ? <p className={`text-xs text-warn ${className ?? ""}`}>Prices from <LocalTime iso={at} /></p> : null;
}
