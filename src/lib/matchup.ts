import type { Game } from "./types";

type Sides = Pick<Game, "league" | "home" | "away">;

/** Fights have no home side. */
export const isFight = ({ league }: Pick<Game, "league">) => league === "mma";
/** Short form, as saved with a bet: "BUF @ KC" or "Strickland vs Imavov". */
export const matchup = (g: Sides) => `${g.away.abbr} ${isFight(g) ? "vs" : "@"} ${g.home.abbr}`;
export const matchupName = (g: Sides) => `${g.away.name} ${isFight(g) ? "vs" : "at"} ${g.home.name}`;
