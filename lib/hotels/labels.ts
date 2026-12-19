// The words on a stay's card and page that come from its data: the badge on
// the photo, the place line, the guest score and the kind filters, in either
// language. Pure, so cards, pages and tests share it.

import type { StayKind } from "./content.ts";
import type { Locale } from "../i18n/locales.ts";

const toNum = (v: number | string | null | undefined): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
};

/** What the guest score is labelled with: Nuitee gives the score and the review count, not their source. */
export const RATING_LABELS: Record<Locale, string> = {
  en: "Guest rating from our booking partner",
  fr: "Note des voyageurs, fournie par notre partenaire de réservation",
};

/** The /listings type filters and the kind of stay in words. */
export const KIND_LABELS_BY_LOCALE: Record<Locale, Record<StayKind, string>> = {
  en: { hotel: "Hotels", dar: "Dars & guest houses", home: "Villas & residences" },
  fr: { hotel: "Hôtels", dar: "Dars et maisons d'hôtes", home: "Villas et résidences" },
};

/** "5-Star Hotel" / "Hôtel 5 étoiles"; "Hotel" when the stars are unknown. */
export function starsLabel(stars: number | string | null, locale: Locale = "en"): string {
  const n = toNum(stars);
  if (locale === "fr") {
    if (!n) return "Hôtel";
    const count = Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ",");
    return `Hôtel ${count} étoiles`;
  }
  return n ? `${Number.isInteger(n) ? n : n.toFixed(1)}-Star Hotel` : "Hotel";
}

/** The label on a stay's photo: "5-Star Hotel", "Dar & Guest House", "Private Residence". */
export function stayBadge(h: { kind: StayKind; stars: number | string | null }, locale: Locale = "en"): string {
  if (h.kind === "dar") return locale === "fr" ? "Dar et maison d'hôtes" : "Dar & Guest House";
  if (h.kind === "home") return locale === "fr" ? "Résidence privée" : "Private Residence";
  return starsLabel(h.stars, locale);
}

/** "9.2 · 1,956 reviews" / "9,2 · 1 956 avis", or null when Nuitee has no rating. */
export function ratingLine(rating: number | string | null, reviews: number | null, locale: Locale = "en"): string | null {
  const r = toNum(rating);
  if (!r) return null;
  if (locale === "fr") {
    const count = reviews && reviews > 0 ? ` · ${reviews.toLocaleString("fr-FR")} avis` : "";
    return `${r.toFixed(1).replace(".", ",")}${count}`;
  }
  const count = reviews && reviews > 0 ? ` · ${reviews.toLocaleString("en-GB")} reviews` : "";
  return `${r.toFixed(1)}${count}`;
}

/**
 * Place names as French readers write them. Most Tunisian places already
 * have their French spelling in the data (Médenine, Gabès); these are the
 * ones that come in English or without their accents.
 */
const FRENCH_PLACES: [RegExp, string][] = [
  [/\bSidi Bou Said\b/g, "Sidi Bou Saïd"],
  [/\bSidi Bousaid\b/g, "Sidi Bou Saïd"],
  [/\bMedenine\b/g, "Médenine"],
  [/\bGabes\b/g, "Gabès"],
  [/\bKebili\b/g, "Kébili"],
  [/\bBeja\b/g, "Béja"],
  [/\bKelibia\b/g, "Kélibia"],
  [/\bAin Draham\b/g, "Aïn Draham"],
  [/\bMedina\b/g, "Médina"],
  // The country, as the address and estate locations write it in English.
  [/\bTunisia\b/g, "Tunisie"],
];

export function frenchPlace(text: string): string {
  return FRENCH_PLACES.reduce((out, [re, fr]) => out.replace(re, fr), text);
}

/** A place line in the given language: "Sidi Bou Said, Tunis" / "Sidi Bou Saïd, Tunis". */
export function placeIn(locale: Locale, place: string): string {
  return locale === "fr" ? frenchPlace(place) : place;
}
