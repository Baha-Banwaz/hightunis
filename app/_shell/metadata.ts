import type { Metadata } from "next";
import { SITE_URL, SITE_CONFIG } from "@/lib/site-config";
import { TWITTER_DEFAULTS } from "@/lib/og";
import { ogDefaults } from "@/lib/i18n/metadata";
import { SITE_TEXT } from "@/lib/i18n/text/shell";
import type { Locale } from "@/lib/i18n/locales";

/**
 * Each root layout's metadata. English is exactly what the single root layout
 * sent before the French site existed; French is the same in French.
 */
export function rootMetadata(locale: Locale): Metadata {
  const text = SITE_TEXT[locale];
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: `${SITE_CONFIG.name} | ${text.tagline}`,
      template: `%s | ${SITE_CONFIG.name}`,
    },
    description: text.description,
    // "./" resolves against metadataBase AND the current route, so one line
    // gives every page its own canonical, including dynamic ones. A bare "/"
    // would make every page claim the homepage. Pages with a French twin set
    // their own alternates (lib/i18n/metadata.ts), canonical included.
    alternates: { canonical: "./" },
    // app/favicon.ico is picked up by convention. These are the surfaces that
    // convention does not cover: the iOS home screen, the Android launcher and
    // the SVG some browsers prefer for the tab.
    icons: {
      icon: [
        { url: "/icons/icon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
        { url: "/icons/icon-512.png", type: "image/png", sizes: "512x512" },
      ],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
    },
    manifest: "/manifest.webmanifest",
    openGraph: {
      ...ogDefaults(locale),
      url: "./",
    },
    twitter: TWITTER_DEFAULTS,
  };
}
