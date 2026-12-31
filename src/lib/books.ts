/** Two feeds can spell a book differently, such as "ESPN BET" and "ESPNBet". */
export const bookKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Holds the sportsbooks someone uses. It's a cookie so pages arrive with their best prices already worked out. */
export const BOOKS_COOKIE = "books";
const MAX_BOOKS = 20;

/** Every sportsbook the two price feeds cover. */
export const LIVE_BOOKS = ["DraftKings", "FanDuel", "BetMGM", "Caesars", "BetRivers", "ESPN BET", "Fanatics"];

export const readBooks = (value: string | undefined): string[] =>
  [...new Set((value ?? "").split(".").filter((k) => /^[a-z0-9]{1,30}$/.test(k)))].slice(0, MAX_BOOKS);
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

/** Choosing none means all of them. */
export const isMine = (name: string, mine: readonly string[]): boolean => !mine.length || mine.includes(bookKey(name));

/** Prices at someone's own sportsbooks, or every price when none of theirs has one. */
export function atMine<T>(prices: T[], mine: readonly string[], name: (price: T) => string): T[] {
  const own = prices.filter((p) => isMine(name(p), mine));
  return own.length ? own : prices;
}

/** Their sportsbooks first, otherwise in the same order. */
export const mineFirst = <T>(prices: T[], mine: readonly string[], name: (price: T) => string): T[] =>
  mine.length ? [...prices.filter((p) => isMine(name(p), mine)), ...prices.filter((p) => !isMine(name(p), mine))] : prices;

/** Says so when a best price is somewhere they don't bet. */
export const bookLabel = (name: string, mine: readonly string[]): string => (isMine(name, mine) ? name : `${name} (not yours)`);
