/** Books that changed their name. Old bets and choices still use the old one. */
const RENAMED: Record<string, string> = { espnbet: "thescorebet" };

/** Two feeds can spell a book differently, such as "theScore Bet" and "TheScoreBet". */
export function bookKey(name: string): string {
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return Object.hasOwn(RENAMED, key) ? RENAMED[key] : key;
}

/** Holds the sportsbooks someone has left on. It's a cookie so pages arrive with their best prices already worked out. */
export const BOOKS_COOKIE = "books";
const MAX_BOOKS = 20;

/** Every sportsbook the two price feeds cover. */
export const LIVE_BOOKS = ["DraftKings", "FanDuel", "BetMGM", "Caesars", "BetRivers", "theScore Bet", "Fanatics", "bet365"];

export const readBooks = (value: string | undefined): string[] =>
  [...new Set((value ?? "").split(".").filter((k) => /^[a-z0-9]{1,30}$/.test(k)).map(bookKey))].slice(0, MAX_BOOKS);
export const writeBooks = (names: string[]): string => readBooks(names.map(bookKey).join(".")).join(".");

/** A choice as devices share it. The cookie is only a copy that the server can read. */
export interface BookChoice {
  books: string[];
  updatedAt: string;
}
export function isBookChoice(x: unknown): x is BookChoice {
  const c = x as BookChoice | null;
  return typeof c === "object" && c !== null && Array.isArray(c.books) && c.books.every((b) => typeof b === "string") && readBooks(c.books.join(".")).length === c.books.length && typeof c.updatedAt === "string" && !Number.isNaN(Date.parse(c.updatedAt));
}

/** An empty list means every sportsbook is on. */
export const isMine = (name: string, mine: readonly string[]): boolean => !mine.length || mine.includes(bookKey(name));

/** Prices at the sportsbooks someone has on, or every price when none of those has one. */
export function atMine<T>(prices: T[], mine: readonly string[], name: (price: T) => string): T[] {
  const own = prices.filter((p) => isMine(name(p), mine));
  return own.length ? own : prices;
}

/** Says so when a price is at a sportsbook they turned off. */
export const bookLabel = (name: string, mine: readonly string[]): string => (isMine(name, mine) ? name : `${name} (turned off)`);
