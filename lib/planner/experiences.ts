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

export interface ExperienceProvider {
  readonly name: string;
  search(destination: Destination, interests: string[], dates?: ExperienceDates): Promise<{ items: ExperienceItem[]; note?: string }>;
}

/** The days the guest is in the destination, YYYY-MM-DD, both inclusive. */
export type ExperienceDates = { from: string; to: string };

// target-lander=NONE: productUrl opens the tour's own viator.com page (still
// with our pid and mcid), not Viator's affiliate landing page, which shows a
// list of similar tours around the one the guest picked.
export const VIATOR_SEARCH_URL = "https://api.viator.com/partner/products/search?target-lander=NONE";
const TOP_N = 5;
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
 * Parses /products/search: keeps day experiences in Tunisia, then ranks by
 * the guest's interests and a review-weighted rating.
 */
export function parseViatorProducts(json: unknown, destination: Destination, interests: string[]): ExperienceItem[] {
  const words = interests
    .flatMap((i) => i.toLowerCase().split(/[^a-z]+/))
    .filter((w) => w.length > 3);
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
      const haystack = `${title} ${typeof p.description === "string" ? p.description : ""}`.toLowerCase();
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
  return items.slice(0, TOP_N).map((x) => x.item);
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

export class ViatorProvider implements ExperienceProvider {
  readonly name = "viator";
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(apiKey: string, timeoutMs = 8000, fetchImpl: typeof fetch = fetch) {
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
  }

  async search(destination: Destination, interests: string[], dates?: ExperienceDates) {
    if (!destination.viator_destination_id) {
      return { items: [], note: `Experiences are not set up for ${destination.name} yet.` };
    }
    const res = await this.fetchImpl(VIATOR_SEARCH_URL, {
      method: "POST",
      headers: {
        "exp-api-key": this.apiKey,
        Accept: "application/json;version=2.0",
        "Accept-Language": "en-US",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(viatorSearchBody(destination.viator_destination_id, dates)),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`Viator answered ${res.status}`);
    const items = parseViatorProducts(await res.json(), destination, interests);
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

export function experienceProviderFromEnv(env: { VIATOR_API_KEY?: string }): ExperienceProvider {
  const key = env.VIATOR_API_KEY?.trim();
  return key ? new ViatorProvider(key) : new NoExperiencesProvider();
}
