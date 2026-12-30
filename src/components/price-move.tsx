import { ArrowDown, ArrowLeftRight, ArrowUp } from "lucide-react";
import type { Move } from "@/lib/moves";

const LOOK = {
  up: { icon: ArrowUp, style: "text-gain", words: "Better than before," },
  down: { icon: ArrowDown, style: "text-loss", words: "Worse than before," },
  mixed: { icon: ArrowLeftRight, style: "text-muted", words: "Changed," },
};

/** An arrow and the earlier number. Up always means better for the bettor. */
export function PriceMove({ move, was }: { move: Move; was: string }) {
  const { icon: Icon, style, words } = LOOK[move.direction];
  return <span className={`flex items-center justify-center gap-0.5 text-[11px] whitespace-nowrap tabular-nums ${style}`}><Icon className="size-3 shrink-0" aria-hidden="true" /><span className="sr-only">{words} </span><span><span className="max-[359px]:sr-only">was </span>{was}</span></span>;
}

export function MovesNote() {
  return (
    <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
      <span>Since yesterday&apos;s check:</span>
      <span className="flex items-center gap-1"><ArrowUp className="size-3.5 text-gain" aria-hidden="true" />better</span>
      <span className="flex items-center gap-1"><ArrowDown className="size-3.5 text-loss" aria-hidden="true" />worse</span>
    </p>
  );
}
