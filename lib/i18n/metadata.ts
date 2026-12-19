// Canonical and hreflang for a page that exists in both languages.
//
// Next REPLACES a layout's `alternates` when a page sets its own, so a page
// that adds hreflang must also name its canonical. Both point at the page
// itself; the pair is the same from either side, and x-default is English.
// Paths are relative: metadataBase (the root layouts) makes them absolute.

import type { Metadata } from "next";
import { OG_LOCALE, frenchPathOf, type Locale } from "./locales.ts";
import { OG_DEFAULTS } from "../og.ts";
import { SITE_TEXT } from "./text/shell.ts";

/** The canonical and the en / fr / x-default links of the page whose English address is enPath. */
export function localeAlternates(locale: Locale, enPath: string): NonNullable<Metadata["alternates"]> {
  const fr = frenchPathOf(enPath);
  if (!fr) return { canonical: enPath };
  return {
    canonical: locale === "fr" ? fr : enPath,
    languages: { en: enPath, fr, "x-default": enPath },
  };
}

/** The page's own address in the given language. */
export function pathIn(locale: Locale, enPath: string): string {
  return locale === "fr" ? (frenchPathOf(enPath) ?? enPath) : enPath;
}

/**
 * The Open Graph defaults for a language. English is exactly what the site
 * has always sent; French adds og:locale fr_FR (with English as the
 * alternate) and a French share-image description.
 */
export function ogDefaults(locale: Locale) {
  if (locale === "en") return OG_DEFAULTS;
  return {
    ...OG_DEFAULTS,
    locale: OG_LOCALE.fr,
    alternateLocale: [OG_LOCALE.en],
    images: OG_DEFAULTS.images.map((image) => ({ ...image, alt: SITE_TEXT.fr.shareImageAlt })),
  };
}
