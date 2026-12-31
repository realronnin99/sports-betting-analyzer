import type { Metadata } from "next";
import { Suspense } from "react";
import { StartFlow } from "@/components/start-flow";
import { TeamList } from "@/components/team-list";
import { Loading } from "@/components/ui";
import { listBooks } from "@/lib/data/my-books";

export const metadata: Metadata = { title: "Quick start" };

export default function StartPage() {
  return <StartFlow books={listBooks()} teams={<Suspense fallback={<Loading />}><TeamList /></Suspense>} />;
}
