// Sitemap entries for a page in one or both languages.
//
// A page with a French twin is listed twice, English then French, and each
// entry names both addresses plus x-default (English): the same set the
// page's own <link rel="alternate" hreflang> tags carry, so the sitemap and
// the pages never disagree. A page in one language (the blog, a guide not
// yet translated) is listed alone, without alternates.

import type { MetadataRoute } from "next";
import { SITE_URL } from "../site-config.ts";

type Entry = MetadataRoute.Sitemap[number];
type Details = Omit<Entry, "url" | "alternates">;

/** "" is the home page: the site's root URL, as the sitemap has always listed it. */
const absolute = (path: string) => `${SITE_URL}${path === "/" ? "" : path}`;

/**
 * The entries for one page: English alone when frPath is null, else the
 * English and French addresses, each naming the other.
 */
export function pageEntries(enPath: string, frPath: string | null, details: Details): MetadataRoute.Sitemap {
  const en = absolute(enPath);
  if (!frPath) return [{ url: en, ...details }];
  const fr = absolute(frPath);
  const alternates = { languages: { en, fr, "x-default": en } };
  return [
    { url: en, ...details, alternates },
    { url: fr, ...details, alternates },
  ];
}
