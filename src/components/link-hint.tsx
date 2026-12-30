"use client";

import { useLinkStatus } from "next/link";

/** Inside a Link: shows at once that a tap registered, if the next page isn't instant. */
export function LinkHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`link-hint ${pending ? "is-pending" : ""}`} />;
}
