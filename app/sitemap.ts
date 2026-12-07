import type { MetadataRoute } from "next";
import { nav } from "@/lib/site";

/**
 * The public pages, for Search Console. Same address rule as app/layout.tsx:
 * SITE_URL is the dev Worker today and becomes the live domain at go live.
 *
 * No lastModified, priority or changefreq. Google ignores the last two, and a
 * lastModified stamped at build time would claim every page changed on every
 * deploy, which is worse than saying nothing. Add real dates if the pages ever
 * carry one.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.SITE_URL ?? process.env.URL ?? "http://localhost:3000").replace(/\/$/, "");
  const paths = [...nav.map((item) => item.href), "/privacy"];
  return paths.map((path) => ({ url: `${base}${path}` }));
}
