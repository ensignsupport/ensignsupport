import type { MetadataRoute } from "next";
import { indexingOn } from "@/lib/site";

/**
 * Search engines stay out until launch. SITE_INDEXING is read when the site is
 * BUILT, so it belongs in the Workers Builds build variables, not the Worker's
 * runtime ones, and only a new build changes this file. One Worker answers on
 * both the custom domain and the workers.dev address, so this opens or closes
 * both at once. The admin area is never indexed.
 */
export default function robots(): MetadataRoute.Robots {
  if (!indexingOn()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  const base = (process.env.SITE_URL ?? process.env.URL ?? "").replace(/\/$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/admin" },
    ...(base ? { sitemap: `${base}/sitemap.xml` } : {}),
  };
}
