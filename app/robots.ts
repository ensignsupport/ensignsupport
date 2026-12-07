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
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
        // Temporary: shows what the build actually read, so a stuck switch can
        // be told apart from a stale deploy. Delete once indexing is on.
        other: {
          "Build-Read-Site-Indexing": JSON.stringify(process.env.SITE_INDEXING ?? null),
          // Names only, never values. Says whether the build container gets the
          // dashboard list at all, or only some of it.
          "Build-Saw-Keys":
            ["SITE_INDEXING", "SITE_URL", "ALERT_TO", "HASH_SALT", "CRON_SECRET", "ADMIN_PASSWORD"]
              .filter((key) => process.env[key])
              .join(",") || "none",
          // Quoted, so a stray space or odd character in a saved name shows up.
          "Build-Saw-Matching":
            Object.keys(process.env)
              .filter((key) => /site|index/i.test(key))
              .map((key) => JSON.stringify(key))
              .join(" ") || "none",
        },
      },
    };
  }
  const base = (process.env.SITE_URL ?? process.env.URL ?? "").replace(/\/$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/admin" },
    ...(base ? { sitemap: `${base}/sitemap.xml` } : {}),
  };
}
