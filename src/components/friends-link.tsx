import { ChevronRight, UsersRound } from "lucide-react";
import Link from "next/link";
import { LinkHint } from "./link-hint";

export function FriendsLink() {
  return (
    <Link href="/friends" className="card relative mt-3 flex min-h-[4.5rem] items-center gap-3 px-4 py-3 hover:bg-raised">
      <UsersRound className="size-6 shrink-0 text-accent" aria-hidden="true" />
      <span className="min-w-0 flex-1"><span className="block font-semibold">Friends&apos; picks</span><span className="mt-0.5 block text-sm text-muted">See what they&apos;re on and tail the ones you like.</span></span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" /><LinkHint />
    </Link>
  );
}
