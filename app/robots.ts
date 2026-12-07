import type { MetadataRoute } from "next";
import { indexingOn } from "@/lib/site";

/**
 * The switch lives in lib/site.ts, not in an environment variable, and only a
 * new build changes this file. One Worker answers on both the custom domain
 * and the workers.dev address, so this opens or closes both at once. The
 * admin area is never indexed.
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
