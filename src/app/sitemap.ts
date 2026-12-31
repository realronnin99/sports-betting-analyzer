import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/games", "/odds", "/check", "/parlay", "/bets", "/calculator", "/value", "/teams", "/methodology", "/privacy", "/terms"].map((path) => ({ url: `${siteUrl()}${path}` }));
}
