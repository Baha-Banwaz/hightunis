// What search engines and link previews read about a stay's page
// (/listings/[slug]): the title, the meta description (also og: and
// twitter:), the photos' alt texts and the JSON-LD.
//
// Built only from what the sync stored from Nuitee: the type of stay, the
// town, the stars, the facilities, the address, the photos' captions and the
// check-in times. A fact the data doesn't hold is left out, never guessed.
// The admin's own title and description (seo_title, seo_description), when
// filled, replace the generated ones. Pure, so it is tested without a
// database (seo.test.ts).

import { descriptionBlocks, type StayKind } from "./content.ts";
import { knownDestination, travellerPlace } from "./destination-names.ts";
import { governorateName } from "./governorates.ts";

export const BRAND = "HighTunis";
export const TITLE_MAX = 65;
/** A long name keeps its town up to here before the town is dropped. */
const TITLE_SOFT_MAX = 70;
export const DESCRIPTION_MIN = 140;
export const DESCRIPTION_MAX = 160;

/** The columns of public.hotels the SEO texts read. */
export type SeoStay = {
  name: string;
  slug: string;
  kind: StayKind;
  /** Null until the first sync after phase 12. */
  hotel_type_id?: number | null;
  city: string | null;
  /** The governorate's slug. */
  governorate: string | null;
  stars: number | string | null;
  address: string | null;
  facilities: readonly string[] | null;
  description: readonly string[] | null;
  photos: readonly string[] | null;
  /** Same order as photos; "" or missing for a photo without one. */
  photo_captions?: readonly (string | null)[] | null;
  checkin_time?: string | null;
  checkout_time?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
};

/** Nuitee's hotel types (GET /data/hotelTypes), as a page names them. */
const TYPE_NOUNS: Record<number, string> = {
  204: "hotel",
  206: "resort",
  219: "aparthotel",
  216: "guest house",
  227: "riad",
  208: "B&B",
  252: "country house",
  224: "luxury tent camp",
  273: "tented camp",
  213: "villa",
  220: "holiday home",
  250: "private holiday home",
  207: "residence",
};
export const TENTS: ReadonlySet<number> = new Set([224, 273]);
/** Governorates in the Sahara: a tent camp there is a desert camp. */
const SAHARA = new Set(["kebili", "tozeur", "tataouine"]);

export const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

const has = (facilities: readonly string[], re: RegExp) => facilities.some((f) => re.test(f.trim()));

/**
 * The facts a description may state, each read from one exact facility
 * name, so "Private beach nearby" never becomes "a private beach".
 */
export type StayFacts = {
  adultsOnly: boolean;
  beachfront: boolean;
  privateBeach: boolean;
  medina: boolean;
  thalasso: boolean;
  spa: boolean;
  hammam: boolean;
  pool: "infinity" | "rooftop" | "indoor and outdoor" | "indoor" | "outdoor" | "plain" | null;
  kidsClub: boolean;
  restaurant: boolean;
  garden: boolean;
  terrace: boolean;
  fitness: boolean;
  /** Everyday facilities, named only when the standout ones leave room. */
  extras: string[];
};

/** Everyday facilities and how a description names them, in this order. */
const EXTRAS: [RegExp, string][] = [
  [/^hot tub\/jacuzzi$/i, "a hot tub"],
  [/^sauna$/i, "a sauna"],
  [/^bar$/i, "a bar"],
  [/^room service$/i, "room service"],
  [/^free (buffet )?breakfast$/i, "free breakfast"],
  [/^airport shuttle$/i, "an airport shuttle"],
  [/^family rooms$/i, "family rooms"],
  [/^free (valet )?parking$/i, "free parking"],
  [/^free wi-?fi$/i, "free WiFi"],
  [/^air conditioning$/i, "air conditioning"],
];

/**
 * In a medina by the data's own words: the description says the stay is
 * "in (the heart of) the medina", or the address ends with the medina as
 * its district ("Rue du Bain, La Medina", "Sousse Medina"). "Near the
 * Medina" and "Rue de la Medina" (a street in Yasmine Hammamet's resort
 * complex) don't count.
 */
const MEDINA_IN_TEXT = /\b(?:in|within|inside)\s+(?:the\s+)?(?:heart\s+of\s+(?:the\s+)?)?(?:la\s+)?(?:[\p{L}'-]+\s+)?medina\b/iu;
const MEDINA_ADDRESS = /(?:^|,\s*)(?:[\p{L}'-]+\s+)?(?:la\s+)?medina\s*$/iu;

export function stayFacts(stay: Pick<SeoStay, "name" | "facilities" | "description" | "address">): StayFacts {
  const f = stay.facilities ?? [];
  const text = descriptionBlocks(stay.description).map((b) => b.text);
  const indoor = has(f, /^indoor pool/i) || has(f, /^indoor\/outdoor pool$/i);
  const outdoor = has(f, /^outdoor pool/i) || has(f, /^indoor\/outdoor pool$/i);
  return {
    adultsOnly: has(f, /^adults?[- ]only$/i),
    beachfront: has(f, /^beachfront$/i),
    privateBeach: has(f, /^(private beach( area)?|on private beach)$/i),
    medina: text.some((t) => MEDINA_IN_TEXT.test(t)) || (!!stay.address && MEDINA_ADDRESS.test(stay.address.trim())),
    thalasso: /thalasso/i.test(stay.name) || has(f, /thalasso/i),
    spa: has(f, /^(spa\/wellness cent(er|re)|full-service spa|spa)$/i),
    hammam: has(f, /hammam/i),
    pool: has(f, /^infinity pool$/i)
      ? "infinity"
      : has(f, /^rooftop pool$/i)
        ? "rooftop"
        : indoor && outdoor
          ? "indoor and outdoor"
          : indoor
            ? "indoor"
            : outdoor
              ? "outdoor"
              : has(f, /^(swimming pool|plunge pool|heated pool|salt-water pool)$/i)
                ? "plain"
                : null,
    kidsClub: has(f, /^kids'? club$/i),
    restaurant: has(f, /^restaurant$/i),
    garden: has(f, /^garden$/i),
    terrace: has(f, /^(terrace|sun terrace|rooftop terrace)$/i),
    fitness: has(f, /^(fitness cent(er|re)|fitness facilities)$/i),
    extras: [...new Set(EXTRAS.filter(([re]) => has(f, re)).map(([, words]) => words))],
  };
}

/** The kind of stay as a noun: Nuitee's type, else what the kind and the name say. */
export function stayNoun(stay: Pick<SeoStay, "kind" | "hotel_type_id" | "name" | "governorate">): string {
  const id = stay.hotel_type_id ?? null;
  if (id !== null && TENTS.has(id) && SAHARA.has(stay.governorate ?? "")) return id === 224 ? "luxury desert camp" : "desert camp";
  if (id !== null && TYPE_NOUNS[id]) return TYPE_NOUNS[id]!;
  if (stay.kind === "hotel") return /\bresort\b/i.test(stay.name) ? "resort" : "hotel";
  if (stay.kind === "dar") return /\briad\b/i.test(stay.name) ? "riad" : "dar & guest house";
  return /\bvilla\b/i.test(stay.name) ? "villa" : "private residence";
}

/** Whole stars 1 to 5, for hotels, resorts and aparthotels only. */
export function starCount(stay: Pick<SeoStay, "kind" | "stars">): number | null {
  const n = Number(stay.stars);
  return stay.kind === "hotel" && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

const article = (phrase: string) => (/^[aeiou]/i.test(phrase) ? "an" : "a");

/** "Gammarth": the town, else the governorate. */
export function town(stay: Pick<SeoStay, "city" | "governorate">): string {
  return clean(stay.city) || governorateName(stay.governorate);
}

export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The town for a title, unless the name already says it ("… Djerba" in Djerba). */
/**
 * Where a stay is, as travellers search for it (destination-names.ts):
 * "Taguermess, Djerba", not "Taguermess, Médenine".
 * - title: the places a title can name, best first, leaving out what the
 *   stay's name already says ("Seabel Rym Beach Djerba, Taguermess").
 * - description: the places a description can name, best first.
 * - locality and region: the JSON-LD address.
 */
export function stayPlaces(stay: Pick<SeoStay, "name" | "city" | "governorate">): {
  title: string[];
  description: string[];
  locality: string;
  region: string;
} {
  const t = town(stay);
  const gov = governorateName(stay.governorate);
  const match = knownDestination(stay.city, stay.governorate);
  const inName = (part: string) => ` ${fold(stay.name)} `.includes(` ${fold(part)} `);
  const titles = (...options: string[][]) => [...new Set(options.map((parts) => parts.filter((p) => p && !inName(p)).join(", ")))];
  // The page's own place line first ("Taguermess, Djerba"), then a shorter one.
  const description = (shorter: string) => [...new Set([travellerPlace(stay.city, stay.governorate), shorter].filter(Boolean))];
  if (!match) {
    return { title: titles([t]), description: description(t), locality: t, region: gov !== t ? gov : "" };
  }
  const { destination: d, how } = match;
  if (how === "town") {
    return { title: titles([t, d.name], [d.name]), description: description(d.name), locality: t, region: d.name };
  }
  // The destination itself takes its usual spelling; a town named after it keeps its own.
  const place = how === "itself" ? d.name : t;
  return {
    title: titles([place]),
    description: description(place),
    locality: place,
    region: how === "named" ? d.name : d.governorateAfter && gov !== place ? gov : "",
  };
}

/**
 * The title's type phrases, best first: "adults-only resort", "beach
 * resort", "medina guest house", "5-star hotel", then the noun alone and a
 * shorter noun. The title takes the first that fits.
 */
export function typePhrases(stay: SeoStay): string[] {
  const noun = stayNoun(stay);
  const facts = stayFacts(stay);
  const stars = starCount(stay);
  const beach = facts.beachfront || facts.privateBeach;
  const home = stay.kind === "home";
  const short = SHORT_NOUNS[noun];
  return [
    ...new Set(
      [
        facts.adultsOnly ? `adults-only ${noun}` : "",
        beach && noun === "resort" ? "beach resort" : "",
        beach && !home && noun !== "resort" ? `beachfront ${noun}` : "",
        facts.medina && !home ? `medina ${noun}` : "",
        stars ? `${stars}-star ${noun}` : "",
        noun,
        short ?? "",
      ].filter(Boolean),
    ),
  ];
}

/** A shorter name for a long noun, for a title that is nearly full. */
const SHORT_NOUNS: Record<string, string> = {
  "luxury desert camp": "desert camp",
  "luxury tent camp": "tent camp",
  "private holiday home": "holiday home",
  "dar & guest house": "guest house",
  "private residence": "residence",
};

export function withBrand(title: string): string {
  return /hightunis/i.test(title) ? title : `${title} | ${BRAND}`;
}

/**
 * "<Name>, <Town>: <type phrase> | HighTunis", within 65 characters: the
 * phrase shortens, then goes, when it doesn't fit. The admin's seo_title
 * wins when filled (the brand is added if it lacks it).
 */
export function stayTitle(stay: SeoStay): string {
  const custom = clean(stay.seo_title);
  if (custom) return withBrand(custom);
  const name = clean(stay.name);
  const bases = stayPlaces(stay).title.map((place) => (place ? `${name}, ${place}` : name));
  // A telling phrase ("beachfront guest house") beats a small town ("Aghir,
  // Djerba" gives way to "Djerba"); the plain noun comes last. Within each,
  // the fullest place first.
  const phrases = typePhrases(stay);
  const noun = stayNoun(stay);
  const plain = (p: string) => p === noun || p === SHORT_NOUNS[noun];
  for (const tier of [phrases.filter((p) => !plain(p)), phrases.filter(plain)]) {
    for (const base of bases) {
      for (const phrase of tier) {
        const title = withBrand(`${base}: ${phrase}`);
        if (title.length <= TITLE_MAX) return title;
      }
    }
  }
  // A long name: with its place up to about 65, else a shorter place, else the name alone.
  if (withBrand(bases[0]!).length <= TITLE_SOFT_MAX) return withBrand(bases[0]!);
  const fits = bases.find((base) => withBrand(base).length <= TITLE_MAX);
  const bare = withBrand(name);
  return fits ? withBrand(fits) : bare.length <= TITLE_MAX ? bare : withBrand(bases[0]!);
}

/** The standout facts, best first, as they read after "with". */
function factPhrases(facts: StayFacts): string[] {
  const out: string[] = [];
  if (facts.privateBeach) out.push("a private beach");
  if (facts.thalasso) out.push("thalassotherapy");
  if (facts.spa) out.push("a spa");
  if (facts.hammam) out.push("a hammam");
  if (facts.pool === "indoor and outdoor") out.push("indoor and outdoor pools");
  else if (facts.pool === "plain") out.push("a pool");
  else if (facts.pool) out.push(`${article(facts.pool)} ${facts.pool} pool`);
  if (facts.kidsClub) out.push("a kids' club");
  if (facts.restaurant) out.push("a restaurant");
  if (facts.garden) out.push("a garden");
  if (facts.terrace) out.push("a terrace");
  if (facts.fitness) out.push("a fitness centre");
  out.push(...facts.extras);
  return out;
}

const list = (items: string[]) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** Villas and homes are booked through the concierge only: no "Book online". */
export function bookingLine(stay: Pick<SeoStay, "kind">): string {
  return stay.kind === "home" ? "Book through our concierge." : "Book online or through our concierge.";
}

/**
 * The generated descriptions a stay could have, most informative first: up
 * to 3 facts, the governorate with the town, then fewer of each, each with
 * and without a closing line about prices.
 */
function descriptionVariants(stay: SeoStay): string[] {
  const facts = stayFacts(stay);
  const stars = starCount(stay);
  const noun = stayNoun(stay);
  const name = clean(stay.name);
  const places = stayPlaces(stay).description;
  const ending = bookingLine(stay);
  // Closing lines about our service, true of every stay of the kind, for a description that is still short.
  const fillers =
    stay.kind === "home"
      ? [
          "Rates and availability on request.",
          "Rates and availability are confirmed on request.",
          "Our concierge confirms the rate for your dates and arranges transfers if needed.",
        ]
      : [
          "Live prices for your dates.",
          "See live prices and availability for your dates.",
          "Prices are live from our booking partner and change with availability.",
        ];
  const all = factPhrases(facts);
  const adjectives = [
    stars ? `${stars}-star` : "",
    facts.adultsOnly ? "adults-only" : "",
    facts.beachfront && stay.kind !== "home" ? "beachfront" : "",
    facts.medina && stay.kind !== "home" ? "medina" : "",
  ].filter(Boolean);
  const out: string[] = [];
  // Fewer adjectives only when a long name leaves no room for them.
  for (let a = adjectives.length; a >= 0; a--) {
    const phrase = [...adjectives.slice(0, a), noun].join(" ");
    for (const where of places) {
      for (let n = Math.min(3, all.length); n >= 0; n--) {
        const lead = `${name} is ${article(phrase)} ${phrase}${where ? ` in ${where}` : ""}`;
        const sentence = `${lead}${n ? ` with ${list(all.slice(0, n))}` : ""}.`;
        out.push(`${sentence} ${ending}`, ...fillers.map((filler) => `${sentence} ${filler} ${ending}`));
      }
    }
  }
  return out;
}

/**
 * The meta description: 140 to 160 characters, unique to the stay (it
 * names it), from the type, the place and 1 to 3 real facts, ending with how
 * to book. The admin's seo_description wins when filled.
 */
export function stayDescription(stay: SeoStay): string {
  const custom = clean(stay.seo_description);
  if (custom) return custom;
  const variants = descriptionVariants(stay);
  const fits = variants.find((d) => d.length >= DESCRIPTION_MIN && d.length <= DESCRIPTION_MAX);
  if (fits) return fits;
  // Nothing lands in the range: the longest under 160, else the shortest.
  const under = variants.filter((d) => d.length <= DESCRIPTION_MAX).sort((a, b) => b.length - a.length);
  return under[0] ?? [...variants].sort((a, b) => a.length - b.length)[0]!;
}

/** Nuitee's photo categories, as words. Others are shown as given, underscores as spaces. */
const CAPTIONS: Record<string, string> = {
  view_surroundings: "view of the surroundings",
  balcony_terrace: "balcony or terrace",
  spa_wellness: "spa and wellness",
  living_space: "living space",
  food_drinks: "food and drinks",
  sports_activities: "sports and activities",
  "recepcion & lobby": "reception and lobby",
  // Nuitee's own spelling of its balcony category.
  "balance & terrace": "balcony or terrace",
  // "Hotel" said of a villa or a dar would be wrong: the room, as such.
  "hotel room": "room",
  "hotel building": "building",
  "hotel reception": "reception",
};

/** Categories that say nothing about the photo ("Dar Ben Gacem: other"): treated as no caption. */
const EMPTY_CAPTIONS = new Set([
  "other", "others", "unknown", "misc", "miscellaneous", "general", "default", "none", "n/a", "na",
  "image", "images", "photo", "photos", "picture", "pictures", "property", "hotel",
  // Nuitee's tag for photos with people in them.
  "human", "humans", "people", "person",
]);

export function captionLabel(caption: string | null | undefined): string {
  const c = clean(caption).toLowerCase();
  if (!c) return "";
  const label = (CAPTIONS[c] ?? c.replace(/_/g, " ").replace(/\s+/g, " ")).slice(0, 80).trim();
  return EMPTY_CAPTIONS.has(label) ? "" : label;
}

/**
 * One alt text per photo: "<Name>: <caption>" when Nuitee captions it
 * ("Dar El Jeld Hotel and Spa: pool"), else "<Name>, <Town>: photo N".
 * Nothing is said about what a photo shows beyond its caption.
 */
export function photoAlts(stay: Pick<SeoStay, "name" | "city" | "governorate" | "photos" | "photo_captions">): string[] {
  const name = clean(stay.name);
  const t = town(stay);
  return (stay.photos ?? []).map((_, i) => {
    const caption = captionLabel(stay.photo_captions?.[i]);
    if (caption) return `${name}: ${caption}`;
    return t ? `${name}, ${t}: photo ${i + 1}` : `${name}: photo ${i + 1}`;
  });
}

/** The facilities worth marking up, in this order, by their own names. */
const AMENITY_ORDER: RegExp[] = [
  /^adults?[- ]only$/i,
  /^beachfront$/i,
  /^(private beach( area)?|on private beach)$/i,
  /^infinity pool$/i,
  /^rooftop pool$/i,
  /^outdoor pool$/i,
  /^indoor pool$/i,
  /^swimming pool$/i,
  /^(spa\/wellness cent(er|re)|full-service spa)$/i,
  /hammam/i,
  /thalasso/i,
  /^restaurant$/i,
  /^bar$/i,
  /^kids'? club$/i,
  /^(fitness cent(er|re)|fitness facilities)$/i,
  /^garden$/i,
  /^terrace$/i,
  /^room service$/i,
  /^airport shuttle$/i,
  /^free wi-?fi$/i,
  /^free parking$/i,
  /^family rooms$/i,
];

export function amenityNames(facilities: readonly string[] | null | undefined, max = 10): string[] {
  const f = (facilities ?? []).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  for (const re of AMENITY_ORDER) {
    if (out.length >= max) break;
    const hit = f.find((x) => re.test(x) && !out.includes(x));
    if (hit) out.push(hit);
  }
  return out;
}

/** schema.org type: Hotel (hotels, resorts), BedAndBreakfast (dars, guest houses), LodgingBusiness (villas, homes, tent camps). */
export function schemaType(stay: Pick<SeoStay, "kind" | "hotel_type_id">): "Hotel" | "BedAndBreakfast" | "LodgingBusiness" {
  if (stay.kind === "hotel") return "Hotel";
  if (stay.kind === "dar") return stay.hotel_type_id !== null && stay.hotel_type_id !== undefined && TENTS.has(stay.hotel_type_id) ? "LodgingBusiness" : "BedAndBreakfast";
  return "LodgingBusiness";
}

/**
 * The stay's JSON-LD. Deliberately absent: geo (no page shows a map),
 * starRating (Nuitee doesn't say its stars are the official classification),
 * aggregateRating and review (the scores come from other sites, which
 * Google forbids marking up as ours).
 */
export function stayJsonLd(stay: SeoStay, siteUrl: string) {
  const amenities = amenityNames(stay.facilities);
  const { locality, region } = stayPlaces(stay);
  const street = clean(stay.address);
  return {
    "@context": "https://schema.org",
    "@type": schemaType(stay),
    name: clean(stay.name),
    url: `${siteUrl}/listings/${stay.slug}`,
    description: stayDescription(stay),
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

/** One of our own estates (public.properties), as its page's title and description read it. */
export type SeoEstate = {
  name: string;
  location: string | null;
  /** The admin's category: "Villas", "Hotels", "Yachts", "Restaurants". */
  category: string | null;
  description: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
};

/** "<Name>, <Location>: villa | HighTunis", within 65 characters, as for the stays. */
export function estateTitle(estate: SeoEstate): string {
  const custom = clean(estate.seo_title);
  if (custom) return withBrand(custom);
  const name = clean(estate.name);
  const place = clean(estate.location);
  const base = place && !` ${fold(name)} `.includes(` ${fold(place)} `) ? `${name}, ${place}` : name;
  const noun = clean(estate.category).toLowerCase().replace(/s$/, "");
  for (const title of [noun ? withBrand(`${base}: ${noun}`) : "", withBrand(base), withBrand(name)]) {
    if (title && title.length <= TITLE_MAX) return title;
  }
  return withBrand(base);
}

/** The admin's seo_description, else the start of the estate's own description, cut at a word. */
export function estateDescription(estate: SeoEstate): string {
  const custom = clean(estate.seo_description);
  if (custom) return custom;
  const text = clean(estate.description);
  if (text.length <= DESCRIPTION_MAX) return text;
  const cut = text.slice(0, DESCRIPTION_MAX - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 100 ? cut.lastIndexOf(" ") : cut.length).replace(/[\s,;:.-]+$/, "")}…`;
}
