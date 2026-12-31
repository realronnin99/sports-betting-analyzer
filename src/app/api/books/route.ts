import { cookies } from "next/headers";
import { bookKey, BOOKS_COOKIE, writeBooks } from "@/lib/books";
import { listBooks } from "@/lib/data/my-books";
import { readJson } from "@/lib/data/guard";

/** Remembers someone's sportsbooks in their own browser. Nothing is stored here. */
export async function PUT(request: Request) {
  const body = (await readJson(request, 2_000)) as { books?: unknown } | null;
  const known = listBooks().map(bookKey);
  if (!Array.isArray(body?.books) || !body.books.every((b) => typeof b === "string" && known.includes(bookKey(b)))) return Response.json({ error: "Bad request" }, { status: 400 });
  const value = writeBooks(body.books);
  const jar = await cookies();
  if (value) jar.set(BOOKS_COOKIE, value, { path: "/", maxAge: 400 * 86_400, sameSite: "lax", secure: new URL(request.url).protocol === "https:" });
  else jar.delete(BOOKS_COOKIE);
  return Response.json({ ok: true });
}
