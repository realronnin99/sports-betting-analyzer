import type { Metadata } from "next";
import { BookSettings } from "@/components/book-picker";
import { PageHeader } from "@/components/ui";
import { listBooks } from "@/lib/data/my-books";

export const metadata: Metadata = { title: "My sportsbooks" };

export default function SportsbooksPage() {
  return (
    <>
      <PageHeader title="My sportsbooks">Pick the ones you use, and best prices across the app will only count those. They sync with your bets if sync is on.</PageHeader>
      <BookSettings books={listBooks()} />
    </>
  );
}
