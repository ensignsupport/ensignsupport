import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { site } from "@/lib/site";
import "./globals.css";

// Self-hosted fonts. Nothing is loaded from Google at runtime.
const geist = localFont({
  src: "./fonts/Geist-Variable-latin.woff2",
  variable: "--font-geist",
  weight: "100 900",
  display: "swap",
});

const caveat = localFont({
  src: "./fonts/Caveat-500-latin.woff2",
  variable: "--font-caveat",
  weight: "500",
  display: "swap",
  preload: false, // used once, on the Home hero only
});

export const metadata: Metadata = {
  // Full addresses for canonical links. SITE_URL (a Worker variable) is the dev
  // address now and the live address at launch. URL is the host's own name for
  // the site's main address, used if SITE_URL is missing. Locally: localhost.
  metadataBase: new URL(process.env.SITE_URL ?? process.env.URL ?? "http://localhost:3000"),
  title: {
    default: `${site.name} · NDIS support coordination and psychosocial recovery coaching`,
    template: `%s · ${site.name}`,
  },
  description:
    "Ensign Support Services provides NDIS support coordination and psychosocial recovery coaching for self-managed and plan-managed participants in South East Queensland.",
  applicationName: site.name,
  formatDetection: { telephone: false, email: false, address: false },
  // Proves to Google Search Console that we own the domain.
  verification: { google: "vRew6Rv-RqI-8PpEzZ2FGAF1_Kyrs4b9z_WB63TrRq4" },
  // Not indexed until launch (see app/robots.ts).
  robots: process.env.SITE_INDEXING === "true" ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAFBFC",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-AU" className={`${geist.variable} ${caveat.variable}`}>
      <body>{children}</body>
    </html>
  );
}
