"use client";

import { UserRoundCheck, UserRoundPlus } from "lucide-react";
import { useState } from "react";
import { followFriend, unfollowFriend, useFriends, useMyRecord } from "@/lib/bet-store";
import { MAX_FRIENDS, type Friend } from "@/lib/friends";
import { MoreLink } from "./ui";

/** On someone's proven record: puts their picks on the Friends page. Hidden on your own. */
export function FollowFriend({ friend }: { friend: Friend }) {
  const friends = useFriends();
  const mine = useMyRecord();
  const [error, setError] = useState("");
  if (mine?.id === friend.id) return null;
  const isOn = Boolean(friends?.some((f) => f.id === friend.id));
  const toggle = () => {
    const ok = isOn ? unfollowFriend(friend.id) : followFriend(friend);
    setError(ok ? "" : (friends?.length ?? 0) >= MAX_FRIENDS ? `You can follow up to ${MAX_FRIENDS} people.` : "This browser refused to save that.");
  };
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className={`btn ${isOn ? "" : "btn-primary"}`} aria-pressed={isOn} disabled={!friends} onClick={toggle}>
          {isOn ? <UserRoundCheck className="size-4 text-accent" aria-hidden="true" /> : <UserRoundPlus className="size-4" aria-hidden="true" />}{isOn ? "Following" : "Follow"}
        </button>
        {isOn ? <MoreLink href="/friends">See friends&apos; picks</MoreLink> : null}
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-loss">{error}</p> : null}
    </div>
  );
}
