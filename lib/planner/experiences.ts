// Experiences, behind a provider interface so Viator can be swapped or joined
// by another source without touching the planner.
//
// Viator (affiliate, Full Access): guests book and pay on viator.com through
// each product's productUrl, which carries the HighTunis partner id. Without
// VIATOR_API_KEY the planner gets an empty list and a note, and carries on
// with stays and transfers.

import type { Destination } from "./types.ts";
import type { ExperienceItem } from "./ledger.ts";
import { roundEur } from "./geo.ts";
import { TtlCache } from "./ttl-cache.ts";
import type { Locale } from "../i18n/locales.ts";

export interface ExperienceProvider {
  readonly name: string;
  search(destination: Destination, interests: string[], dates?: ExperienceDates): Promise<{ items: ExperienceItem[]; note?: string }>;
  /**
   * The real price of one experience for this party on this day, or why it
   * cannot be booked for them. null when the source cannot tell.
   */
  priceFor?(productCode: string, date: string, party: Party): Promise<PartyPrice | null>;
}

export type Party = { adults: number; childrenAges: number[] };
export type PartyPrice = { bookable: true; totalEur: number } | { bookable: false; reason: string };

/** The days the guest is in the destination, YYYY-MM-DD, both inclusive. */
export type ExperienceDates = { from: string; to: string };

// target-lander=NONE: productUrl opens the tour's own viator.com page (still
// with our pid and mcid), not Viator's affiliate landing page, which shows a
// list of similar tours around the one the guest picked.
export const VIATOR_SEARCH_URL = "https://api.viator.com/partner/products/search?target-lander=NONE";
const VIATOR_PRODUCT_URL = "https://api.viator.com/partner/products/";
const VIATOR_AVAILABILITY_URL = "https://api.viator.com/partner/availability/check";
/** Results per search for a short visit. */
const TOP_N = 5;
/** Results per search for a long stay, so most of its days can hold an experience. */
const MAX_N = 12;

/**
 * How many experiences a search returns: five for a visit of up to five
 * days, then one per day, up to twelve. A fortnight in one place needs more
 * to choose from than a weekend.
 */
export function experienceLimit(dates?: ExperienceDates): number {
  if (!dates) return TOP_N;
  const days = Math.round((Date.parse(dates.to) - Date.parse(dates.from)) / 86_400_000) + 1;
  return Number.isFinite(days) ? Math.min(MAX_N, Math.max(TOP_N, days)) : TOP_N;
}
const PAGE = 50;

/**
 * Viator's destinations in Tunisia (the country and every city under it, from
 * /destinations). Its destination filter also matches products that merely
 * list a place, so a Delhi tour can come back for Djerba; a product is kept
 * only when its primary destination is one of these.
 */
export const VIATOR_TUNISIA_IDS = new Set(["4393", "4394", "4457", "4466", "24335", "27430", "30157", "50631", "50632"]);

/** Viator tag "Transportation Rentals" (scooters, cars): not an experience. */
const RENTAL_TAG = 21751;

/**
 * Transfers are priced by HighTunis itself (quote_transfer). Suppliers tag day
 * tours with transfer tags too, so the title decides; "with private transfer"
 * or "transfers included" is a tour with pickup and stays.
 */
function isTransferOrRental(title: string, tags: unknown[]): boolean {
  if (tags.includes(RENTAL_TAG)) return true;
  if (!/\b(transfers?|transfert|shuttle)\b/i.test(title)) return false;
  return !/\bwith\b.*\btransfers?\b|\btransfers? included\b/i.test(title);
}

/**
 * Rating pulled toward a prior by the number of reviews, so a single 5-star
 * review does not outrank 4.8 from 300 travellers.
 */
function weightedRating(rating: number | null, reviews: number | null): number {
  const PRIOR = 4.4;
  const WEIGHT = 10;
  const n = reviews ?? 0;
  return ((rating ?? PRIOR) * n + PRIOR * WEIGHT) / (n + WEIGHT);
}

function primaryDestination(p: Json): string | null {
  const primary = arr(p.destinations).map(obj).find((d) => d?.primary) ?? obj(arr(p.destinations)[0]);
  const ref = primary?.ref;
  return typeof ref === "string" || typeof ref === "number" ? String(ref) : null;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function durationOf(d: Json | undefined): string | null {
  if (!d) return null;
  const fixed = num(d.fixedDurationInMinutes);
  if (fixed) return formatMinutes(fixed);
  const from = num(d.variableDurationFromMinutes);
  const to = num(d.variableDurationToMinutes);
  if (from && to) return `${formatMinutes(from)} – ${formatMinutes(to)}`;
  return null;
}

/** The largest image variant up to ~800px wide. */
function photoOf(product: Json): string | null {
  const image = obj(arr(product.images).find((i) => obj(i)?.isCover) ?? arr(product.images)[0]);
  const variants = arr(image?.variants)
    .map(obj)
    .filter((v): v is Json => !!v && typeof v.url === "string" && /^https:\/\//.test(v.url as string));
  if (variants.length === 0) return null;
  variants.sort((a, b) => (num(a.width) ?? 0) - (num(b.width) ?? 0));
  const fit = variants.filter((v) => (num(v.width) ?? 0) <= 800).pop() ?? variants[0]!;
  return fit.url as string;
}

/**
 * Interest words in both languages, for the French site: there Viator's
 * titles are French, while the model may name the guest's interests in
 * either language. Written without accents, as they are matched.
 */
const INTEREST_SYNONYMS: [string, string][] = [
  ["camel", "dromadaire"],
  ["camel", "chameau"],
  ["food", "cuisine"],
  ["food", "gastronomie"],
  ["cooking", "cuisine"],
  ["history", "histoire"],
  ["historic", "historique"],
  ["ruin", "ruine"],
  ["roman", "romain"],
  ["archaeology", "archeologie"],
  ["museum", "musee"],
  ["mosaic", "mosaique"],
  ["market", "marche"],
  ["beach", "plage"],
  ["boat", "bateau"],
  ["sailing", "voile"],
  ["diving", "plongee"],
  ["fishing", "peche"],
  ["hiking", "randonnee"],
  ["horse", "cheval"],
  ["wine", "vignoble"],
  ["pottery", "poterie"],
  ["craft", "artisanat"],
  ["photography", "photo"],
  ["bird", "oiseau"],
  ["wellness", "bien-etre"],
  ["sunset", "coucher"],
  ["family", "famille"],
  ["kids", "enfants"],
  ["adventure", "aventure"],
];

/** Lower case, accents dropped: "Désert" and "desert" read the same. */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** The words an interest list is matched on, at least four letters each. */
export function interestWords(interests: string[], language: Locale = "en"): string[] {
  if (language === "en") {
    // As before the French site.
    return interests.flatMap((i) => i.toLowerCase().split(/[^a-z]+/)).filter((w) => w.length > 3);
  }
  const words = new Set<string>();
  for (const interest of interests) {
    const own = fold(interest).split(/[^a-z-]+/).filter(Boolean);
    for (const w of own) if (w.length > 3) words.add(w);
    // A whole word of the interest, or its plural, brings its other-language word.
    const padded = ` ${own.join(" ")} `;
    const has = (w: string) => padded.includes(` ${w} `) || padded.includes(` ${w}s `);
    for (const [en, fr] of INTEREST_SYNONYMS) {
      if (has(en) || has(fr)) {
        words.add(en);
        words.add(fr);
      }
    }
  }
  return [...words];
}

/**
 * Parses /products/search: keeps day experiences in Tunisia, then ranks by
 * the guest's interests and a review-weighted rating. On the French site the
 * titles are French, and interests match in either language.
 */
export function parseViatorProducts(
  json: unknown,
  destination: Destination,
  interests: string[],
  limit = TOP_N,
  language: Locale = "en",
): ExperienceItem[] {
  const words = interestWords(interests, language);
  const allowed = new Set(VIATOR_TUNISIA_IDS);
  if (destination.viator_destination_id) allowed.add(destination.viator_destination_id);

  const items = arr(obj(json)?.products)
    .map(obj)
    .filter((p): p is Json => !!p)
    .map((p) => {
      const code = typeof p.productCode === "string" ? p.productCode : null;
      const title = typeof p.title === "string" ? p.title : null;
      const url = typeof p.productUrl === "string" && /^https:\/\//.test(p.productUrl) ? p.productUrl : null;
      const fromPrice = num(obj(obj(p.pricing)?.summary)?.fromPrice);
      if (!code || !title || !url || fromPrice === null) return null;
      const where = primaryDestination(p);
      if (!where || !allowed.has(where)) return null;
      if (isTransferOrRental(title, arr(p.tags))) return null;
      const reviews = obj(p.reviews);
      const rating = num(reviews?.combinedAverageRating);
      const count = num(reviews?.totalReviews);
      const text = `${title} ${typeof p.description === "string" ? p.description : ""}`;
      const haystack = language === "en" ? text.toLowerCase() : fold(text);
      const matches = words.filter((w) => haystack.includes(w)).length;
      const item: ExperienceItem = {
        kind: "experience",
        ref: `exp:${code}`,
        title,
        destination: destination.slug,
        fromPriceEur: roundEur(fromPrice),
        rating: rating === null ? null : Math.round(rating * 10) / 10,
        reviews: count,
        duration: durationOf(obj(p.duration)),
        photo: photoOf(p),
        url,
      };
      return { item, matches, score: weightedRating(rating, count) };
    })
    .filter((x): x is { item: ExperienceItem; matches: number; score: number } => !!x);

  items.sort((a, b) => b.matches - a.matches || b.score - a.score);
  return items.slice(0, limit).map((x) => x.item);
}

/** The /products/search request: day experiences of 1 to 12 hours, rated 4+. */
export function viatorSearchBody(viatorDestinationId: string, dates?: ExperienceDates) {
  return {
    filtering: {
      destination: viatorDestinationId,
      durationInMinutes: { from: 60, to: 720 },
      rating: { from: 4, to: 5 },
      ...(dates ? { startDate: dates.from, endDate: dates.to } : {}),
    },
    // Viator's own order (it favours products that sell); ours is applied on top.
    sorting: { sort: "DEFAULT" },
    pagination: { start: 1, count: PAGE },
    currency: "EUR",
  };
}

// --- the price for the guest's own party -----------------------------------------
//
// Search results carry a "from" price per person, which Viator works out for
// a group of two. One guest alone often pays more per person, and some tours
// need a minimum group (the private 4x4 trips: 2 or 3 adults). So the tours a
// plan picks are checked with /availability/check for the real party and day.

type PaxMix = { ageBand: string; numberOfTravelers: number }[];

const BAND_WORD: Record<string, [string, string]> = {
  ADULT: ["adult", "adults"],
  CHILD: ["child", "children"],
  INFANT: ["infant", "infants"],
  YOUTH: ["young person", "young people"],
  SENIOR: ["senior", "seniors"],
  TRAVELER: ["traveller", "travellers"],
};
const word = (band: string, n: number) => (BAND_WORD[band] ?? [band.toLowerCase(), band.toLowerCase()])[n === 1 ? 0 : 1];

/**
 * The party as Viator age bands for one product (its pricingInfo), or the
 * reason the product cannot take this party. null when the product does not
 * say, so the caller keeps the search price.
 */
export function viatorPaxMix(product: unknown, party: Party): { paxMix: PaxMix } | { reason: string } | null {
  const p = obj(product);
  const bands = arr(obj(p?.pricingInfo)?.ageBands)
    .map(obj)
    .filter((b): b is Json => !!b && typeof b.ageBand === "string")
    .map((b) => ({
      band: b.ageBand as string,
      start: num(b.startAge) ?? 0,
      end: num(b.endAge) ?? 99,
      min: num(b.minTravelersPerBooking) ?? 0,
      max: num(b.maxTravelersPerBooking) ?? 99,
    }));
  if (bands.length === 0) return null;

  const total = party.adults + party.childrenAges.length;
  const counts = new Map<string, number>();
  const add = (band: string) => counts.set(band, (counts.get(band) ?? 0) + 1);
  const traveller = bands.find((b) => b.band === "TRAVELER");
  const adultBand = bands.find((b) => b.band === "ADULT") ?? [...bands].sort((a, b) => b.end - a.end)[0]!;
  if (traveller) {
    counts.set("TRAVELER", total);
  } else {
    for (let i = 0; i < party.adults; i++) add(adultBand.band);
    for (const age of party.childrenAges) add((bands.find((b) => b.band !== "ADULT" && age >= b.start && age <= b.end) ?? adultBand).band);
  }

  for (const b of bands) {
    const n = counts.get(b.band) ?? 0;
    const used = n > 0 || b === adultBand || b === traveller;
    if (used && n < b.min) return { reason: `needs at least ${b.min} ${word(b.band, b.min)}` };
    if (n > b.max) return { reason: `takes at most ${b.max} ${word(b.band, b.max)}` };
  }
  const req = obj(p?.bookingRequirements);
  const minAll = num(req?.minTravelersPerBooking);
  const maxAll = num(req?.maxTravelersPerBooking);
  if (minAll !== null && total < minAll) return { reason: `needs at least ${minAll} travellers` };
  if (maxAll !== null && total > maxAll) return { reason: `takes at most ${maxAll} travellers` };

  return { paxMix: [...counts].filter(([, n]) => n > 0).map(([ageBand, numberOfTravelers]) => ({ ageBand, numberOfTravelers })) };
}

/** The cheapest available option in an /availability/check answer, as the party's total. */
export function parseViatorAvailability(json: unknown): PartyPrice {
  const prices = arr(obj(json)?.bookableItems)
    .map(obj)
    .filter((b): b is Json => !!b && b.available === true)
    .map((b) => num(obj(obj(b.totalPrice)?.price)?.recommendedRetailPrice))
    .filter((n): n is number => n !== null && n > 0);
  if (prices.length === 0) return { bookable: false, reason: "is not running that day" };
  return { bookable: true, totalEur: roundEur(Math.min(...prices)) };
}

/**
 * Product content changes rarely; age bands are read once a day per product.
 * Only the age bands are used, which are the same in every language, so the
 * content is always asked for in English and one cache serves both sites.
 */
const productCache = new TtlCache<unknown>(24 * 60 * 60 * 1000, 300);

/** What Viator is asked to write titles and descriptions in. */
const ACCEPT_LANGUAGE: Record<Locale, string> = { en: "en-US", fr: "fr-FR" };

export class ViatorProvider implements ExperienceProvider {
  readonly name = "viator";
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly language: Locale;

  constructor(apiKey: string, timeoutMs = 8000, fetchImpl: typeof fetch = fetch, language: Locale = "en") {
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
    this.language = language;
  }

  async search(destination: Destination, interests: string[], dates?: ExperienceDates) {
    if (!destination.viator_destination_id) {
      return { items: [], note: `Experiences are not set up for ${destination.name} yet.` };
    }
    const res = await this.fetchImpl(VIATOR_SEARCH_URL, {
      method: "POST",
      headers: this.headers(this.language),
      body: JSON.stringify(viatorSearchBody(destination.viator_destination_id, dates)),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`Viator answered ${res.status}`);
    const items = parseViatorProducts(await res.json(), destination, interests, experienceLimit(dates), this.language);
    if (items.length === 0) {
      return {
        items,
        note: dates
          ? `No well-rated experiences in ${destination.name} run on these dates. Suggest activities without prices; HighTunis can arrange them on request.`
          : `No well-rated experiences found in ${destination.name}. Suggest activities without prices; HighTunis can arrange them on request.`,
      };
    }
    return { items };
  }

  private headers(language: Locale = "en") {
    return {
      "exp-api-key": this.apiKey,
      Accept: "application/json;version=2.0",
      "Accept-Language": ACCEPT_LANGUAGE[language],
      "Content-Type": "application/json",
    };
  }

  private async product(code: string): Promise<unknown> {
    const cached = productCache.get(code);
    if (cached) return cached;
    const res = await this.fetchImpl(VIATOR_PRODUCT_URL + encodeURIComponent(code), { headers: this.headers(), signal: AbortSignal.timeout(this.timeoutMs) });
    if (!res.ok) throw new Error(`Viator product answered ${res.status}`);
    const json = await res.json();
    productCache.set(code, json);
    return json;
  }

  async priceFor(productCode: string, date: string, party: Party): Promise<PartyPrice | null> {
    const mix = viatorPaxMix(await this.product(productCode), party);
    if (!mix) return null;
    if ("reason" in mix) return { bookable: false, reason: mix.reason };
    const res = await this.fetchImpl(VIATOR_AVAILABILITY_URL, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ productCode, travelDate: date, currency: "EUR", paxMix: mix.paxMix }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    // 400 "Invalid paxMix": a rule the product content did not spell out.
    if (res.status === 400) return { bookable: false, reason: "cannot be booked for this group" };
    if (!res.ok) throw new Error(`Viator availability answered ${res.status}`);
    return parseViatorAvailability(await res.json());
  }
}

/** Used while there is no Viator key: the planner continues without experiences. */
export class NoExperiencesProvider implements ExperienceProvider {
  readonly name = "none";
  async search() {
    return {
      items: [],
      note: "Bookable experiences are not available yet. Suggest activities in the day plan without prices; HighTunis can arrange them on request.",
    };
  }
}

export function experienceProviderFromEnv(env: { VIATOR_API_KEY?: string }, language: Locale = "en"): ExperienceProvider {
  const key = env.VIATOR_API_KEY?.trim();
  return key ? new ViatorProvider(key, undefined, undefined, language) : new NoExperiencesProvider();
}
