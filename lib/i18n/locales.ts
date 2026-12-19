// The site's two languages and how their addresses pair up.
//
// English keeps the addresses it always had (no /en prefix). French lives
// under /fr, with French words where a page has one (/fr/a-propos) and the
// same slug for every stay (/fr/listings/<slug>). Pages without a French
// version (the blog, the legal pages) have no pair: the language switcher
// sends a reader from them to the French home page.
//
// Pure, so it is tested without Next (locales.test.ts) and used by server
// and client code alike.

export type Locale = "en" | "fr";
export const LOCALES: readonly Locale[] = ["en", "fr"];
export const DEFAULT_LOCALE: Locale = "en";

/** HTML lang, hreflang and Open Graph locale for each language. */
export const HTML_LANG: Record<Locale, string> = { en: "en", fr: "fr" };
export const OG_LOCALE: Record<Locale, string> = { en: "en_GB", fr: "fr_FR" };

export const isLocale = (value: unknown): value is Locale => value === "en" || value === "fr";

/** English page -> French page, for the pages with a fixed address. */
const STATIC_PAIRS: readonly (readonly [en: string, fr: string])[] = [
  ["/", "/fr"],
  ["/listings", "/fr/listings"],
  ["/guides", "/fr/guides"],
  ["/about", "/fr/a-propos"],
  ["/services", "/fr/services"],
  ["/contact", "/fr/contact"],
  ["/thank-you", "/fr/merci"],
];

/** The region guides' French slugs. A guide not listed keeps its English slug. */
export const GUIDE_SLUGS_FR: Readonly<Record<string, string>> = {
  "where-to-stay-in-tunis": "ou-loger-a-tunis",
  "where-to-stay-in-djerba": "ou-loger-a-djerba",
};

export const guideSlugFr = (slug: string): string => GUIDE_SLUGS_FR[slug] ?? slug;

export function guideSlugFromFr(frSlug: string): string {
  const hit = Object.entries(GUIDE_SLUGS_FR).find(([, fr]) => fr === frSlug);
  return hit ? hit[0] : frSlug;
}

/** "/fr/listings/x?y#z" -> "/fr/listings/x": no query, no hash, no trailing slash. */
export function cleanPath(pathname: string | null | undefined): string {
  const path = (pathname ?? "/").split("?")[0]!.split("#")[0]!;
  const trimmed = path.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function localeOf(pathname: string | null | undefined): Locale {
  const path = cleanPath(pathname);
  return path === "/fr" || path.startsWith("/fr/") ? "fr" : "en";
}

/** The French address of an English page, or null when it has none. */
export function frenchPathOf(enPath: string): string | null {
  const path = cleanPath(enPath);
  // Vercel renders the home page under /index.
  if (path === "/index") return "/fr";
  const pair = STATIC_PAIRS.find(([en]) => en === path);
  if (pair) return pair[1];
  const stay = path.match(/^\/listings\/([^/]+)$/);
  if (stay) return `/fr/listings/${stay[1]}`;
  const guide = path.match(/^\/guides\/([^/]+)$/);
  if (guide) return `/fr/guides/${guideSlugFr(guide[1]!)}`;
  return null;
}

/** The English address of a French page, or null when the path is not one of ours. */
export function englishPathOf(frPath: string): string | null {
  const path = cleanPath(frPath);
  if (path === "/fr/index") return "/";
  const pair = STATIC_PAIRS.find(([, fr]) => fr === path);
  if (pair) return pair[0];
  const stay = path.match(/^\/fr\/listings\/([^/]+)$/);
  if (stay) return `/listings/${stay[1]}`;
  const guide = path.match(/^\/fr\/guides\/([^/]+)$/);
  if (guide) return `/guides/${guideSlugFromFr(guide[1]!)}`;
  return null;
}

/**
 * Where a link to an English page goes in the given language: the French
 * page when there is one, else the English page itself (the blog, the legal
 * pages). Query and hash are kept.
 */
export function localePath(locale: Locale, enHref: string): string {
  if (locale === "en") return enHref;
  const match = enHref.match(/^([^?#]*)(.*)$/);
  const path = match?.[1] ?? enHref;
  const rest = match?.[2] ?? "";
  if (!path.startsWith("/")) return enHref;
  const fr = frenchPathOf(path);
  return fr ? `${fr}${rest}` : enHref;
}

/**
 * Where the language switcher goes from this page: the same page in the
 * other language, else that language's home page.
 */
export function switchPath(pathname: string | null | undefined, to: Locale): string {
  const path = cleanPath(pathname);
  const from = localeOf(path);
  if (from === to) return path;
  if (to === "fr") return frenchPathOf(path) ?? "/fr";
  return englishPathOf(path) ?? "/";
}

/**
 * Both addresses of a page that has the pair, for hreflang:
 * { en, fr } from either side; null for a page in one language only.
 */
export function pagePair(pathname: string): { en: string; fr: string } | null {
  const path = cleanPath(pathname);
  if (localeOf(path) === "fr") {
    const en = englishPathOf(path);
    return en ? { en, fr: path } : null;
  }
  const fr = frenchPathOf(path);
  return fr ? { en: path === "/index" ? "/" : path, fr } : null;
}
