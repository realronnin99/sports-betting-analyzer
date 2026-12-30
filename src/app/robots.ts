import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Player pages, records and the API can use up the data allowance, so crawlers stay out. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: ["/api/", "/props/", "/record/"] }, sitemap: `${siteUrl()}/sitemap.xml` };
}
