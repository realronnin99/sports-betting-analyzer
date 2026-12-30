import { LocalTime } from "./local-time";

/** For games on the schedule that no listed sportsbook had a price for yet. `at` is the next price check. */
export function PricesDue({ at }: { at?: string }) {
  return <>No sportsbook prices yet.{at ? <> Next check: <LocalTime iso={at} />.</> : null}</>;
}
