import type { Locale } from "./locales.ts";

/**
 * One table of words in both languages. The French table must have every key
 * the English one has, with the same type, so a missing translation fails the
 * build rather than showing a blank on the page.
 *
 * Each part of the site keeps its own small table (lib/i18n/text/*), so a
 * client component ships only the words it uses.
 */
export function bilingual<T>(en: T, fr: NoInfer<T>): Readonly<Record<Locale, T>> {
  return { en, fr };
}

/** "1 stay" / "3 stays", for tables that need a count. */
export const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Numbers as each language writes them: 1,234 and 1 234. */
export function formatNumber(locale: Locale, n: number): string {
  return n.toLocaleString(locale === "fr" ? "fr-FR" : "en");
}
