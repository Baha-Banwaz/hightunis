// Experiences, behind a provider interface so Viator can be swapped or joined
// by another source without touching the planner.
//
// Viator is not approved yet. Without VIATOR_API_KEY the planner gets an
// empty list and a note, and carries on with stays and transfers.

import type { Destination } from "./types.ts";
import type { ExperienceItem } from "./ledger.ts";
import { roundEur } from "./geo.ts";

export interface ExperienceProvider {
  readonly name: string;
  search(destination: Destination, interests: string[]): Promise<{ items: ExperienceItem[]; note?: string }>;
}

export const VIATOR_SEARCH_URL = "https://api.viator.com/partner/products/search";
const TOP_N = 5;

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

/** Parses /products/search and floats products matching the guest's interests up. */
export function parseViatorProducts(json: unknown, destination: Destination, interests: string[]): ExperienceItem[] {
  const words = interests
    .flatMap((i) => i.toLowerCase().split(/[^a-z]+/))
    .filter((w) => w.length > 3);

  const items = arr(obj(json)?.products)
    .map(obj)
    .filter((p): p is Json => !!p)
    .map((p) => {
      const code = typeof p.productCode === "string" ? p.productCode : null;
      const title = typeof p.title === "string" ? p.title : null;
      const url = typeof p.productUrl === "string" && /^https:\/\//.test(p.productUrl) ? p.productUrl : null;
      const fromPrice = num(obj(obj(p.pricing)?.summary)?.fromPrice);
      if (!code || !title || !url || fromPrice === null) return null;
      const reviews = obj(p.reviews);
      const haystack = `${title} ${typeof p.description === "string" ? p.description : ""}`.toLowerCase();
      const matches = words.filter((w) => haystack.includes(w)).length;
      const item: ExperienceItem = {
        kind: "experience",
        ref: `exp:${code}`,
        title,
        destination: destination.slug,
        fromPriceEur: roundEur(fromPrice),
        rating: num(reviews?.combinedAverageRating),
        reviews: num(reviews?.totalReviews),
        duration: durationOf(obj(p.duration)),
        photo: photoOf(p),
        url,
      };
      return { item, matches };
    })
    .filter((x): x is { item: ExperienceItem; matches: number } => !!x);

  // Viator already sorted by traveler rating; a stable sort on interest
  // matches keeps that order within each group.
  items.sort((a, b) => b.matches - a.matches);
  return items.slice(0, TOP_N).map((x) => x.item);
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

  async search(destination: Destination, interests: string[]) {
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
      body: JSON.stringify({
        filtering: { destination: destination.viator_destination_id },
        sorting: { sort: "TRAVELER_RATING", order: "DESCENDING" },
        pagination: { start: 1, count: 30 },
        currency: "EUR",
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`Viator answered ${res.status}`);
    return { items: parseViatorProducts(await res.json(), destination, interests) };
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
