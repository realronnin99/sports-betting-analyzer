import { cookies } from "next/headers";
import { bookKey, BOOKS_COOKIE, LIVE_BOOKS, readBooks } from "../books";
import { BOOKS } from "./sample/config";
import { getProvider } from "./index";

/** Names of the sportsbooks prices come from. */
export const listBooks = (): string[] => (getProvider().info.isSimulated ? BOOKS.map((b) => b.bookName) : LIVE_BOOKS);

/** The visitor's sportsbooks, or none when every one counts. Only for pages, inside Suspense. */
export async function getMyBooks(): Promise<string[]> {
  const known = listBooks().map(bookKey);
  return readBooks((await cookies()).get(BOOKS_COOKIE)?.value).filter((k) => known.includes(k));
}
