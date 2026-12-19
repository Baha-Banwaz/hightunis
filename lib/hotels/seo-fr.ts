// The French versions of seo.ts's texts, for /fr/listings/[slug]: the title,
// the meta description (also og: and twitter:), the photos' alt texts and the
// JSON-LD.
//
// The facts are the English page's own (stayFacts, stayNoun, the places):
// they are read from the English row, because Nuitee writes its facility
// names in English and the French list is a translation of it. Only the words
// change: French nouns with their gender, "à Hammamet" and "au Kef", "un spa"
// and "une piscine à débordement". A fact the data doesn't hold is left out,
// as in English.
//
// The admin's French title and description (seo_title_fr, seo_description_fr)
// replace the generated ones when filled; the caller passes them as the
// stay's seo_title and seo_description. The English overrides never reach a
// French page (lib/i18n/overlay.ts). Pure; tested in seo-fr.test.ts.

import { frenchPlace } from "./labels.ts";
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  TITLE_MAX,
  amenityNames,
  captionLabel,
  clean,
  fold,
  schemaType,
  starCount,
  stayFacts,
  stayNoun,
  stayPlaces,
  town,
  withBrand,
  type SeoEstate,
  type SeoStay,
  type StayFacts,
} from "./seo.ts";

/** A long name keeps its place up to here before the place is dropped, as in English. */
const TITLE_SOFT_MAX = 70;

type Gender = "m" | "f";
type Noun = { word: string; gender: Gender };

const m = (word: string): Noun => ({ word, gender: "m" });
const f = (word: string): Noun => ({ word, gender: "f" });

/** stayNoun's English nouns, in French. */
const NOUNS: Record<string, Noun> = {
  hotel: m("hôtel"),
  resort: m("resort"),
  aparthotel: m("appart'hôtel"),
  "guest house": f("maison d'hôtes"),
  riad: m("riad"),
  "B&B": f("chambre d'hôtes"),
  "country house": f("maison de campagne"),
  "luxury tent camp": m("camp de tentes de luxe"),
  "tented camp": m("camp de tentes"),
  "luxury desert camp": m("camp de luxe dans le désert"),
  "desert camp": m("camp dans le désert"),
  villa: f("villa"),
  "holiday home": f("maison de vacances"),
  "private holiday home": f("maison de vacances privée"),
  residence: f("résidence"),
  "dar & guest house": f("maison d'hôtes"),
  "private residence": f("résidence privée"),
};

/** A shorter name for a long noun, for a title that is nearly full. */
const SHORT_NOUNS: Record<string, string> = {
  "camp de luxe dans le désert": "camp dans le désert",
  "camp de tentes de luxe": "camp de tentes",
  "maison de vacances privée": "maison de vacances",
  "résidence privée": "résidence",
};

/** The kind of stay as a French noun, with its gender. */
export function stayNounFr(stay: Pick<SeoStay, "kind" | "hotel_type_id" | "name" | "governorate">): Noun {
  return NOUNS[stayNoun(stay)] ?? (stay.kind === "hotel" ? m("hôtel") : stay.kind === "dar" ? f("maison d'hôtes") : f("résidence privée"));
}

const article = (gender: Gender) => (gender === "f" ? "une" : "un");
const agree = (word: string, gender: Gender) => (gender === "f" ? `${word}e` : word);

/** "à Hammamet", "au Kef", "aux Kerkennah"; "à La Marsa" keeps its article. */
export function inPlace(place: string): string {
  if (/^Le\s/.test(place)) return `au ${place.slice(3)}`;
  if (/^Les\s/.test(place)) return `aux ${place.slice(4)}`;
  return `à ${place}`;
}

/** "de Tunis", "du Kef", "d'El Jem"; an h is not elided ("de Hammamet"). */
export function ofPlace(place: string): string {
  if (/^Le\s/.test(place)) return `du ${place.slice(3)}`;
  if (/^Les\s/.test(place)) return `des ${place.slice(4)}`;
  return /^[AEIOUYÉÈÊÎÔaeiouyéèêîô]/.test(place) ? `d'${place}` : `de ${place}`;
}

/** French nouns of the places a stay's texts name: "Sidi Bou Saïd", "Médenine". */
function placesFr(stay: Pick<SeoStay, "name" | "city" | "governorate">) {
  const p = stayPlaces(stay);
  return {
    title: p.title.map(frenchPlace),
    description: p.description.map(frenchPlace),
    locality: frenchPlace(p.locality),
    region: frenchPlace(p.region),
  };
}

const BEACH = "en bord de mer";
const MEDINA = "dans la médina";

/**
 * The title's type phrases, best first: "hôtel réservé aux adultes",
 * "resort en bord de mer", "maison d'hôtes dans la médina", "hôtel 5
 * étoiles", then the noun alone and a shorter noun. The title takes the first
 * that fits.
 */
export function typePhrasesFr(stay: SeoStay): string[] {
  const noun = stayNounFr(stay);
  const facts = stayFacts(stay);
  const stars = starCount(stay);
  const beach = facts.beachfront || facts.privateBeach;
  const home = stay.kind === "home";
  const short = SHORT_NOUNS[noun.word];
  return [
    ...new Set(
      [
        facts.adultsOnly ? `${noun.word} ${agree("réservé", noun.gender)} aux adultes` : "",
        beach && !home ? `${noun.word} ${BEACH}` : "",
        facts.medina && !home ? `${noun.word} ${MEDINA}` : "",
        stars ? `${noun.word} ${stars} étoiles` : "",
        noun.word,
        short ?? "",
      ].filter(Boolean),
    ),
  ];
}

/**
 * "<Name>, <Place> : <type phrase> | HighTunis", within 65 characters, as
 * the English title is built: the phrase shortens, then goes, when it
 * doesn't fit. The admin's seo_title_fr wins when filled (the brand is added
 * if it lacks it).
 */
export function stayTitleFr(stay: SeoStay): string {
  const custom = clean(stay.seo_title);
  if (custom) return withBrand(custom);
  const name = clean(stay.name);
  const bases = placesFr(stay).title.map((place) => (place ? `${name}, ${place}` : name));
  const phrases = typePhrasesFr(stay);
  const noun = stayNounFr(stay).word;
  const plain = (p: string) => p === noun || p === SHORT_NOUNS[noun];
  for (const tier of [phrases.filter((p) => !plain(p)), phrases.filter(plain)]) {
    for (const base of bases) {
      for (const phrase of tier) {
        const title = withBrand(`${base} : ${phrase}`);
        if (title.length <= TITLE_MAX) return title;
      }
    }
  }
  if (withBrand(bases[0]!).length <= TITLE_SOFT_MAX) return withBrand(bases[0]!);
  const fits = bases.find((base) => withBrand(base).length <= TITLE_MAX);
  const bare = withBrand(name);
  return fits ? withBrand(fits) : bare.length <= TITLE_MAX ? bare : withBrand(bases[0]!);
}

/** seo.ts's everyday facilities (StayFacts.extras), in French. */
const EXTRAS: Record<string, string> = {
  "a hot tub": "un jacuzzi",
  "a sauna": "un sauna",
  "a bar": "un bar",
  "room service": "un service en chambre",
  "free breakfast": "le petit-déjeuner offert",
  "an airport shuttle": "une navette aéroport",
  "family rooms": "des chambres familiales",
  "free parking": "un parking gratuit",
  "free WiFi": "le Wi-Fi gratuit",
  "air conditioning": "la climatisation",
};

const POOLS: Record<NonNullable<StayFacts["pool"]>, string> = {
  infinity: "une piscine à débordement",
  rooftop: "une piscine sur le toit",
  "indoor and outdoor": "des piscines intérieure et extérieure",
  indoor: "une piscine intérieure",
  outdoor: "une piscine extérieure",
  plain: "une piscine",
};

/** The standout facts, best first, as they read after "avec", in the English order. */
export function factPhrasesFr(facts: StayFacts): string[] {
  const out: string[] = [];
  if (facts.privateBeach) out.push("une plage privée");
  if (facts.thalasso) out.push("des soins de thalassothérapie");
  if (facts.spa) out.push("un spa");
  if (facts.hammam) out.push("un hammam");
  if (facts.pool) out.push(POOLS[facts.pool]);
  if (facts.kidsClub) out.push("un club enfants");
  if (facts.restaurant) out.push("un restaurant");
  if (facts.garden) out.push("un jardin");
  if (facts.terrace) out.push("une terrasse");
  if (facts.fitness) out.push("une salle de sport");
  out.push(...facts.extras.map((e) => EXTRAS[e]).filter((e): e is string => Boolean(e)));
  return out;
}

const list = (items: string[]) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} et ${items.at(-1)}`);

/** Villas and homes are booked through the concierge only: no "en ligne". */
export function bookingLineFr(stay: Pick<SeoStay, "kind">): string {
  return stay.kind === "home" ? "Réservation via notre conciergerie." : "Réservez en ligne ou via notre conciergerie.";
}

/**
 * The generated descriptions a stay could have, most informative first, as
 * in English: up to 3 facts, the fuller place first, then fewer of each,
 * each with and without a closing line about prices.
 */
function descriptionVariants(stay: SeoStay): string[] {
  const facts = stayFacts(stay);
  const stars = starCount(stay);
  const noun = stayNounFr(stay);
  const name = clean(stay.name);
  const places = placesFr(stay).description;
  const ending = bookingLineFr(stay);
  const fillers =
    stay.kind === "home"
      ? [
          "Tarifs et disponibilités sur demande.",
          "Tarifs et disponibilités confirmés sur demande.",
          "Notre conciergerie confirme le tarif pour vos dates et organise les transferts si besoin.",
        ]
      : [
          "Prix en direct pour vos dates.",
          "Consultez les prix et les disponibilités en direct pour vos dates.",
          "Les prix viennent en direct de notre partenaire de réservation et varient selon les disponibilités.",
        ];
  const all = factPhrasesFr(facts);
  // The English adjectives, in their order, as French words after the noun.
  const qualifiers: { words: string; medina?: true }[] = [
    stars ? { words: `${stars} étoiles` } : null,
    facts.adultsOnly ? { words: `${agree("réservé", noun.gender)} aux adultes` } : null,
    facts.beachfront && stay.kind !== "home" ? { words: BEACH } : null,
    facts.medina && stay.kind !== "home" ? { words: MEDINA, medina: true as const } : null,
  ].filter((q): q is { words: string; medina?: true } => q !== null);
  const out: string[] = [];
  for (let a = qualifiers.length; a >= 0; a--) {
    const kept = qualifiers.slice(0, a);
    const inMedina = kept.some((q) => q.medina);
    const phrase = [noun.word, ...kept.filter((q) => !q.medina).map((q) => q.words)].join(" ");
    for (const where of places) {
      // "dans la médina de Tunis"; with a two-part place, "dans la médina, à Houmt Souk, Djerba".
      const at = inMedina
        ? ` ${MEDINA}${where ? (where.includes(",") ? `, ${inPlace(where)}` : ` ${ofPlace(where)}`) : ""}`
        : where
          ? ` ${inPlace(where)}`
          : "";
      for (let n = Math.min(3, all.length); n >= 0; n--) {
        const sentence = `${name} est ${article(noun.gender)} ${phrase}${at}${n ? `, avec ${list(all.slice(0, n))}` : ""}.`;
        out.push(`${sentence} ${ending}`, ...fillers.map((filler) => `${sentence} ${filler} ${ending}`));
      }
    }
  }
  return out;
}

/**
 * The French meta description: 140 to 160 characters, unique to the stay
 * (it names it), from the type, the place and 1 to 3 real facts, ending with
 * how to book. The admin's seo_description_fr wins when filled.
 */
export function stayDescriptionFr(stay: SeoStay): string {
  const custom = clean(stay.seo_description);
  if (custom) return custom;
  const variants = descriptionVariants(stay);
  const fits = variants.find((d) => d.length >= DESCRIPTION_MIN && d.length <= DESCRIPTION_MAX);
  if (fits) return fits;
  const under = variants.filter((d) => d.length <= DESCRIPTION_MAX).sort((a, b) => b.length - a.length);
  return under[0] ?? [...variants].sort((a, b) => a.length - b.length)[0]!;
}

/**
 * Nuitee's photo categories (as captionLabel words them) in French. A
 * category without a French word gives "photo N", never an English word in a
 * French alt text.
 */
const CAPTIONS: Record<string, string> = {
  pool: "piscine",
  "swimming pool": "piscine",
  "outdoor pool": "piscine extérieure",
  "indoor pool": "piscine intérieure",
  room: "chambre",
  bedroom: "chambre",
  suite: "suite",
  bathroom: "salle de bain",
  restaurant: "restaurant",
  bar: "bar",
  lobby: "hall",
  reception: "réception",
  "reception and lobby": "réception et hall",
  building: "bâtiment",
  exterior: "extérieur",
  facade: "façade",
  interior: "intérieur",
  entrance: "entrée",
  view: "vue",
  "sea view": "vue sur la mer",
  "view of the surroundings": "vue sur les environs",
  "balcony or terrace": "balcon ou terrasse",
  balcony: "balcon",
  terrace: "terrasse",
  "rooftop terrace": "terrasse sur le toit",
  "spa and wellness": "spa et bien-être",
  spa: "spa",
  hammam: "hammam",
  "living space": "espace de vie",
  "living room": "salon",
  lounge: "salon",
  "dining area": "salle à manger",
  kitchen: "cuisine",
  "food and drinks": "repas et boissons",
  breakfast: "petit-déjeuner",
  "sports and activities": "sports et activités",
  fitness: "salle de sport",
  gym: "salle de sport",
  beach: "plage",
  garden: "jardin",
  "meeting room": "salle de réunion",
  parking: "parking",
};

export function captionLabelFr(caption: string | null | undefined): string {
  return CAPTIONS[captionLabel(caption)] ?? "";
}

/**
 * One alt text per photo: "<Name> : <légende>" when Nuitee's category has a
 * French word ("Dar El Jeld Hotel and Spa : piscine"), else "<Name>, <Ville>
 * : photo N".
 */
export function photoAltsFr(stay: Pick<SeoStay, "name" | "city" | "governorate" | "photos" | "photo_captions">): string[] {
  const name = clean(stay.name);
  const t = frenchPlace(town(stay));
  return (stay.photos ?? []).map((_, i) => {
    const caption = captionLabelFr(stay.photo_captions?.[i]);
    if (caption) return `${name} : ${caption}`;
    return t ? `${name}, ${t} : photo ${i + 1}` : `${name} : photo ${i + 1}`;
  });
}

/**
 * The stay's JSON-LD on its French page: the English one's fields, with the
 * French address, description and URL. Amenities take their French names
 * when the French facility list is in (the same order as the English, so the
 * same position); else Nuitee's own names. No ratings, stars or coordinates,
 * as in English.
 */
export function stayJsonLdFr(stay: SeoStay, siteUrl: string, facilitiesFr?: readonly string[] | null) {
  const english = (stay.facilities ?? []).map((x) => x.trim());
  const french = facilitiesFr && facilitiesFr.length === (stay.facilities ?? []).length ? facilitiesFr : null;
  const amenities = amenityNames(stay.facilities).map((name) => {
    const i = english.indexOf(name);
    return french && i >= 0 && clean(french[i]) ? clean(french[i]) : name;
  });
  const { locality, region } = placesFr(stay);
  const street = clean(stay.address);
  return {
    "@context": "https://schema.org",
    "@type": schemaType(stay),
    name: clean(stay.name),
    url: `${siteUrl}/fr/listings/${stay.slug}`,
    description: stayDescriptionFr(stay),
    image: (stay.photos ?? []).filter((p) => /^https:\/\//.test(p)).slice(0, 5),
    address: {
      "@type": "PostalAddress",
      ...(street ? { streetAddress: street } : {}),
      ...(locality ? { addressLocality: locality } : {}),
      ...(region ? { addressRegion: region } : {}),
      addressCountry: "TN",
    },
    ...(amenities.length
      ? { amenityFeature: amenities.map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })) }
      : {}),
    ...(stay.checkin_time ? { checkinTime: stay.checkin_time } : {}),
    ...(stay.checkout_time ? { checkoutTime: stay.checkout_time } : {}),
  };
}

/** The admin's estate categories ("Villas", "Hotels"), singular, in French. */
const ESTATE_NOUNS: Record<string, string> = {
  villa: "villa",
  hotel: "hôtel",
  yacht: "yacht",
  restaurant: "restaurant",
};

/** A category as a French noun, as estateTitle reads it: lower case, without its plural s. */
const estateNoun = (category: string | null | undefined) => ESTATE_NOUNS[clean(category).toLowerCase().replace(/s$/, "")] ?? "";

/** An estate category as a French label: "Villas" stays "Villas", "Hotel" becomes "Hôtel". */
export function estateCategoryFr(category: string | null | undefined): string {
  const c = clean(category);
  const noun = estateNoun(c);
  if (!noun) return c;
  return `${noun[0]!.toUpperCase()}${noun.slice(1)}${/s$/i.test(c) ? "s" : ""}`;
}

/** "<Name>, <Lieu> : villa | HighTunis", within 65 characters; seo_title_fr wins when filled. */
export function estateTitleFr(estate: SeoEstate): string {
  const custom = clean(estate.seo_title);
  if (custom) return withBrand(custom);
  const name = clean(estate.name);
  const place = frenchPlace(clean(estate.location));
  const base = place && !` ${fold(name)} `.includes(` ${fold(place)} `) ? `${name}, ${place}` : name;
  const noun = estateNoun(estate.category);
  for (const title of [noun ? withBrand(`${base} : ${noun}`) : "", withBrand(base), withBrand(name)]) {
    if (title && title.length <= TITLE_MAX) return title;
  }
  return withBrand(base);
}
