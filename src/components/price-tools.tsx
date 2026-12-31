"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { BooksLink } from "./book-picker";
import { ParlaySwitch } from "./parlay-bar";
import { PriceAlertSwitch } from "./price-alert";

/** Everything else that can be done with prices, folded away so the prices come first. */
export function PriceTools({ canAlert, className = "" }: { canAlert: boolean; className?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(!isOpen)} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-medium text-muted hover:text-ink">
        {canAlert ? "Parlays, alerts and more" : "Parlays and more"}<ChevronDown className={`-mr-1 size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {/* Choosing one is the end of it: the bar above the menu takes over. */}
      <div id={id} hidden={!isOpen} onClick={() => setIsOpen(false)}>
        <div className="flex flex-wrap gap-2 pt-2"><ParlaySwitch />{canAlert ? <PriceAlertSwitch /> : null}<BooksLink /></div>
      </div>
    </div>
  );
}
