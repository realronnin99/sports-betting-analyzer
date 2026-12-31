import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/games", "/odds", "/check", "/parlay", "/promos", "/bets", "/calculator", "/value", "/teams", "/sportsbooks", "/alerts", "/methodology", "/privacy", "/terms"].map((path) => ({ url: `${siteUrl()}${path}` }));
}
