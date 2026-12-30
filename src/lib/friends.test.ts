import { describe, expect, it } from "vitest";
import { findRecordId, isFriends, isOpen, MAX_FRIENDS } from "./friends";
import { groupByPlayer } from "./player-props";
import type { PropRow } from "./prop-row";
import { mergeDocs, readDoc } from "./sync-doc";
import type { Bet } from "./types";

const id = "a1".repeat(12);
const list = (n: number, updatedAt = "2026-12-30T00:00:00Z") => ({ people: Array.from({ length: n }, () => ({ id, name: "Mike" })), updatedAt });

describe("friends", () => {
  it("finds a record in a pasted message", () => {
    expect(findRecordId(`my picks https://oddsorbit.app/record/${id} lol`)).toBe(id);
    for (const bad of ["", id, `/record/${id.slice(1)}`, `/record/${id}ff`, "https://oddsorbit.app/bets"]) expect(findRecordId(bad)).toBeNull();
  });
  it("rejects a damaged list", () => {
    expect(isFriends(list(MAX_FRIENDS))).toBe(true);
    for (const bad of [null, {}, list(MAX_FRIENDS + 1), list(1, "soon"), { ...list(0), people: [null] }, { ...list(0), people: [{ id: "x", name: "a" }] }, { ...list(0), people: [{ id, name: "a".repeat(25) }] }]) expect(isFriends(bad)).toBe(false);
  });
  it("syncs the newest list, and survives a device that doesn't know about friends", () => {
    const mine = readDoc({ friends: list(2) });
    expect(mergeDocs(mine, readDoc({})).friends).toEqual(list(2));
    expect(mergeDocs(mine, readDoc({ friends: list(0, "2026-12-31T00:00:00Z") })).friends?.people).toEqual([]);
  });
  it("only offers picks whose games haven't started", () => {
    const pick = { result: "pending", startsAt: "2026-12-30T10:00:00Z" } as Bet;
    const at = Date.parse(pick.startsAt!);
    expect([isOpen(pick, at - 1), isOpen(pick, at), isOpen({ ...pick, result: "won" }, at - 1), isOpen({ ...pick, startsAt: undefined }, at)]).toEqual([true, false, false, false]);
  });
});

it("groups props by player, most props first, keeping same-named players on different teams apart", () => {
  const row = (player: string, team: string, stat: string) => ({ player, team, stat }) as PropRow;
  const groups = groupByPlayer([row("B", "PHI", "Points"), row("A", "PHI", "Points"), row("A", "PHX", "Points"), row("B", "PHI", "Assists")]);
  expect(groups.map((g) => [g.player, g.team, g.props.map((p) => p.stat)])).toEqual([["B", "PHI", ["Points", "Assists"]], ["A", "PHI", ["Points"]], ["A", "PHX", ["Points"]]]);
});
