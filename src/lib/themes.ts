/** Color themes. The values live in globals.css; `swatch` previews [background, card, accent]. */
export const THEMES = [
  { id: "emerald", name: "Emerald", swatch: ["#080e0c", "#1a2521", "#3ddc97"] },
  { id: "ocean", name: "Ocean", swatch: ["#070c14", "#182331", "#5cb8ff"] },
  { id: "violet", name: "Violet", swatch: ["#0b0914", "#211c33", "#b79bff"] },
  { id: "magenta", name: "Magenta", swatch: ["#100911", "#2a1b2c", "#f58bea"] },
  { id: "midnight", name: "Midnight", swatch: ["#000000", "#1b1d1f", "#f2f4f5"] },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];
export const THEME_KEY = "linescope.theme";

/** Runs before the first paint, so the page never flashes the wrong colors. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(${JSON.stringify(THEMES.map((t) => t.id))}.indexOf(t)>0)document.documentElement.dataset.theme=t}catch(e){}`;
