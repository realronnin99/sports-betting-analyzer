"use client";

import Link, { useLinkStatus } from "next/link";

function Label({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return <span aria-live="polite">{pending ? "Loading…" : children}</span>;
}

/** For links that do slow or costly work: loads only when chosen, and says so while it does. */
export function PendingLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} prefetch={false} rel="nofollow" scroll={false} className="btn btn-primary"><Label>{children}</Label></Link>;
}
