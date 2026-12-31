import type { Metadata } from "next";
import { BookSettings } from "@/components/book-picker";
import { PageHeader } from "@/components/ui";
import { listBooks } from "@/lib/data/my-books";

export const metadata: Metadata = { title: "My sportsbooks" };

export default function SportsbooksPage() {
  return (
    <>
      <PageHeader title="My sportsbooks">Turn off any you don&apos;t want to see. Your choice syncs with your bets if sync is on.</PageHeader>
      <BookSettings books={listBooks()} />
    </>
  );
}
