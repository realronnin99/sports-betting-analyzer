"use client";

import { Star } from "lucide-react";
import { toggleFollow, useFollows } from "@/lib/bet-store";
import { teamKey, type TeamRef } from "@/lib/follows";

/** `label` is the short text shown; `name` is read out. */
export function FollowButton({ team, name, label }: { team: TeamRef; name: string; label: string }) {
  const follows = useFollows();
  const isOn = Boolean(follows?.some((t) => teamKey(t) === teamKey(team)));
  return (
    <button type="button" aria-label={`${isOn ? "Following" : "Follow"} ${label} (${name})`} disabled={!follows} onClick={() => toggleFollow(team)}
      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium ${isOn ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-muted hover:text-ink"}`}>
      <Star className={`size-4 ${isOn ? "fill-current" : ""}`} aria-hidden="true" />{isOn ? "Following" : "Follow"} {label}
    </button>
  );
}
