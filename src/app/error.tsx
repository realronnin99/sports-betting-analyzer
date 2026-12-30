"use client";

import { Empty } from "@/components/ui";

export default function ErrorPage() {
  return (
    <Empty title="Couldn't load this page" isPage>
      <p>The data source may be unavailable. Your saved bets aren&apos;t affected.</p>
      <button type="button" className="btn mt-4" onClick={() => window.location.reload()}>Reload</button>
    </Empty>
  );
}
