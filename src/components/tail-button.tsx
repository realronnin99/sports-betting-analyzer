import { Copy } from "lucide-react";
import Link from "next/link";
import { shareHref, type SharedBet } from "@/lib/shared-bet";
import { LinkHint } from "./link-hint";

/** Opens someone's pick on the page where it can be checked and tracked. */
export function TailButton({ pick }: { pick: SharedBet }) {
  const href = shareHref(pick);
  return href ? <Link href={href} aria-label={`Tail ${pick.selection}`} className="btn btn-primary relative px-4!"><Copy className="size-4" aria-hidden="true" />Tail<LinkHint /></Link> : null;
}
