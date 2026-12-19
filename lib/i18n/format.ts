// Prices and dates as each language writes them: "€240" and "240 €",
// "Mon 12 May" and "lun. 12 mai". Same numbers, never rounded differently.

import type { Locale } from "./locales.ts";

const INTL: Record<Locale, string> = { en: "en-IE", fr: "fr-FR" };

const eur: Record<Locale, Intl.NumberFormat> = {
  en: new Intl.NumberFormat(INTL.en, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }),
  fr: new Intl.NumberFormat(INTL.fr, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }),
};
const eurCents: Record<Locale, Intl.NumberFormat> = {
  en: new Intl.NumberFormat(INTL.en, { style: "currency", currency: "EUR", minimumFractionDigits: 2 }),
  fr: new Intl.NumberFormat(INTL.fr, { style: "currency", currency: "EUR", minimumFractionDigits: 2 }),
};

/** Whole euros: "€240", "240 €". */
export function formatEur(amount: number, locale: Locale = "en"): string {
  return eur[locale].format(Math.round(amount));
}

/** To the cent, for small sums such as a city tax: "€7.45", "7,45 €". */
export function formatEurCents(amount: number, locale: Locale = "en"): string {
  return eurCents[locale].format(amount);
}

/** The Intl locale a language formats dates with (en-GB keeps "Mon 12 May"). */
export function dateLocale(locale: Locale): string {
  return locale === "fr" ? "fr-FR" : "en-GB";
}
