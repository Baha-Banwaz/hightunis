// The destination names travellers search for ("Djerba", "Hammamet"), for
// stay page titles, descriptions and structured data. Each belongs to one
// governorate of the /listings region filter and lists the towns, as
// Nuitee spells them, that are part of it. A town counts only inside its
// own governorate, and a town not listed keeps "<town>, <governorate>":
// nothing is guessed from distances. Pure, for the server and the tests.

import { governorateName } from "./governorates.ts";
import { placeLine } from "./place.ts";

export type KnownDestination = {
  name: string;
  /** Its governorate's slug, as in governorates.ts. */
  governorate: string;
  /** Other spellings of the name itself ("Jerba"); accents and case don't matter. */
  spellings?: string[];
  /** Towns that are part of it but go by their own name ("Taguermess"). */
  towns?: string[];
  /**
   * Whether the governorate follows the name in a description ("Hammamet,
   * Nabeul"). Not for Djerba: travellers search for Djerba, not Médenine.
   */
  governorateAfter: boolean;
  /**
   * Whether it leads its governorate's name in the /listings region filter
   * ("Djerba & Médenine"). The region still holds the governorate's other
   * towns (Zarzis, Toujane), so the governorate stays in the label.
   */
  leadsRegion?: boolean;
};

export const KNOWN_DESTINATIONS: KnownDestination[] = [
  {
    name: "Djerba",
    governorate: "medenine",
    spellings: ["Jerba", "Jarbah", "Ile de Djerba"],
    // The island's towns. Not Zarzis, Hassi Jerbi or Toujane: Médenine, but on the mainland.
    towns: [
      "Houmt Souk", "Houmt Essouk", "Houmt El Souk", "Midoun", "Midun", "Mezraya", "Mezraia", "Mezrane",
      "Aghir", "Taguermess", "Erriadh", "Er Riadh", "Triffa", "Al Maqarisah", "Mgarsa", "Sidi Mehrez",
      "Sidi Mahrez", "Ajim", "Guellala", "Sedouikech", "El May", "Mellita", "Tezdaine", "Cedriane", "Arkou",
    ],
    governorateAfter: false,
    leadsRegion: true,
  },
  { name: "Hammamet", governorate: "nabeul", governorateAfter: true, leadsRegion: true },
  { name: "Sousse", governorate: "sousse", towns: ["Port El Kantaoui", "El Kantaoui", "Kantaoui"], governorateAfter: false },
  { name: "Monastir", governorate: "monastir", towns: ["Skanes"], governorateAfter: false },
  { name: "Tozeur", governorate: "tozeur", governorateAfter: false },
  { name: "Douz", governorate: "kebili", governorateAfter: true, leadsRegion: true },
  { name: "Tabarka", governorate: "jendouba", governorateAfter: true, leadsRegion: true },
  { name: "Sidi Bou Said", governorate: "tunis", spellings: ["Sidi Bousaid"], governorateAfter: true },
  { name: "La Marsa", governorate: "tunis", spellings: ["Marsa", "El Marsa"], governorateAfter: true },
  { name: "Gammarth", governorate: "tunis", spellings: ["Gamarth"], governorateAfter: true },
];

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export type DestinationMatch = {
  destination: KnownDestination;
  /**
   * "itself": the town is the destination ("Hammamet", "Sidi Bou Saïd").
   * "named": the town's name holds it ("Djerba Midun", "Yasmine Hammamet").
   * "town": a town of it with its own name ("Taguermess").
   */
  how: "itself" | "named" | "town";
};

/** The well-known destination a stay's town belongs to, or null. */
export function knownDestination(
  town: string | null | undefined,
  governorate: string | null | undefined,
): DestinationMatch | null {
  const t = fold(town ?? "");
  if (!t || !governorate) return null;
  for (const destination of KNOWN_DESTINATIONS) {
    if (destination.governorate !== governorate) continue;
    const names = [destination.name, ...(destination.spellings ?? [])].map(fold);
    if (names.includes(t)) return { destination, how: "itself" };
    if (names.some((n) => ` ${t} `.includes(` ${n} `))) return { destination, how: "named" };
    if ((destination.towns ?? []).map(fold).includes(t)) return { destination, how: "town" };
  }
  return null;
}

/**
 * Where a stay is, as travellers say it: "Taguermess, Djerba", "Djerba
 * Midun", "Hammamet, Nabeul", and "Zarzis, Médenine" for a town that is not
 * part of a known destination. The place line on stay pages and cards, and
 * the first place a stay's meta description names.
 */
export function travellerPlace(town: string | null | undefined, governorate: string | null | undefined): string {
  const gov = governorateName(governorate);
  const t = (town ?? "").replace(/\s+/g, " ").trim() || gov;
  const match = knownDestination(town, governorate);
  if (!match) return placeLine(t, gov);
  const { destination: d, how } = match;
  if (how === "town") return `${t}, ${d.name}`;
  // The destination itself takes its usual spelling; a town named after it keeps its own.
  const place = how === "itself" ? d.name : t;
  return d.governorateAfter ? placeLine(place, gov) : place;
}

/** A governorate as the /listings region filter names it: "Djerba & Médenine", "Tunis". */
export function regionLabel(governorate: string): string {
  const gov = governorateName(governorate);
  const lead = KNOWN_DESTINATIONS.find((d) => d.governorate === governorate && d.leadsRegion);
  return lead && gov ? `${lead.name} & ${gov}` : gov;
}
