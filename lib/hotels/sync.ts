// Brings public.hotels in line with Nuitee: once a day (Vercel cron) and on
// "Sync now" in the admin. Names, ratings, types and the list (all of
// Tunisia, one call) refresh every time; descriptions, photos with their
// captions, facilities and check-in times for new stays, for stays fetched
// before captions were kept, and every 7 days for the rest. A run starts no new details fetch
// after 35 seconds, to finish within Vercel's 60 (all ~160 stays take about
// 25): any left show the list's photo and text until a later run (the daily
// cron, or Sync now again) gets to them. Prices are never stored: pages ask Nuitee live (prices.ts).
//
// The admin's choices (featured, order, hidden) are never touched. A hotel
// that stops matching the filters is kept with them and only leaves the site
// (in_feed = false), so it comes back as it was if it matches again.

import type { Destination } from "../planner/types.ts";
import { assignSlugs, descriptionParagraphs, selectFeed, type FeedHotel, type HotelDetails, type StayKind } from "./content.ts";
import { hotelDetails, listCountryStays, type ContentOptions } from "./liteapi-content.ts";

const DETAILS_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const DETAILS_CONCURRENCY = 2;
/** Details fetched per run, and the time after which no new fetch starts. */
const DETAILS_PER_RUN = 200;
const DETAILS_TIME_BUDGET_MS = 35_000;

/** A row of public.hotels as the sync reads it. */
export type StoredHotel = {
  liteapi_id: string;
  slug: string;
  synced_at: string;
  photos: string[] | null;
  in_feed: boolean;
  /** Null for details fetched before phase 12 (no captions or check-in times yet): fetched again. */
  photo_captions?: string[] | null;
};

/** What the sync writes: every Nuitee column, none of the admin's. */
export type HotelUpsert = {
  liteapi_id: string;
  slug: string;
  name: string;
  kind: StayKind;
  hotel_type_id: number | null;
  city: string | null;
  governorate_auto: string | null;
  destination_slug: string | null;
  stars: number | null;
  rating: number | null;
  review_count: number | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  chain: string | null;
  in_feed: boolean;
  updated_at: string;
  // Only when details were fetched (or for a new hotel):
  description?: string[];
  photos?: string[];
  photo_captions?: string[];
  facilities?: string[];
  checkin_time?: string | null;
  checkout_time?: string | null;
  synced_at?: string;
};

export interface HotelStore {
  existing(): Promise<StoredHotel[]>;
  /** Slugs used by estates, which hotel slugs must not collide with. */
  estateSlugs(): Promise<string[]>;
  upsert(rows: HotelUpsert[]): Promise<void>;
  /** Marks every hotel not in `keep` as out of the feed. */
  markOutOfFeed(keep: string[]): Promise<string[]>;
}

export type SyncResult = {
  inFeed: number;
  added: string[];
  /** The page slugs of the stays in `added`, in the same order. */
  addedSlugs: string[];
  dropped: string[];
  detailsFetched: number;
  detailsFailed: string[];
  /** Stays still showing the list's photo and text, for a later run. */
  detailsWaiting: number;
  byKind: Record<StayKind, number>;
};

export class SyncAborted extends Error {}

async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}

export type SyncOptions = ContentOptions & {
  now?: Date;
  detailsPerRun?: number;
  /** Milliseconds, for the time budget; tests pass a fake. */
  clock?: () => number;
};

export async function syncHotels(destinations: Destination[], store: HotelStore, opts: SyncOptions): Promise<SyncResult> {
  const now = opts.now ?? new Date();
  const clock = opts.clock ?? Date.now;
  // The list must answer: a failed list would otherwise take every stay off
  // the site until the next sync.
  let candidates: FeedHotel[];
  try {
    candidates = await listCountryStays(destinations, opts);
  } catch (err) {
    throw new SyncAborted(`The list of stays could not be read from Nuitee (${err instanceof Error ? err.message : "error"}). Nothing was changed.`);
  }
  const feed = selectFeed(candidates);
  if (feed.length === 0) throw new SyncAborted("Nuitee returned no stays that match. Nothing was changed.");

  const [existing, estateSlugs] = await Promise.all([store.existing(), store.estateSlugs()]);
  const known = new Map(existing.map((h) => [h.liteapi_id, h]));

  // Existing stays keep their slug (links and search results stay valid).
  const taken = new Set([...estateSlugs, ...existing.map((h) => h.slug)]);
  const newSlugs = assignSlugs(feed.filter((h) => !known.has(h.liteapiId)), taken);

  const stale = (h: StoredHotel | undefined) =>
    !h ||
    !h.photos?.length ||
    h.photo_captions === null ||
    now.getTime() - new Date(h.synced_at).getTime() > DETAILS_MAX_AGE_MS;
  const age = (h: FeedHotel) => new Date(known.get(h.liteapiId)?.synced_at ?? 0).getTime();
  // New stays first (best rated first), then the oldest details.
  const needDetails = feed
    .filter((h) => stale(known.get(h.liteapiId)))
    .sort(
      (a, b) =>
        Number(known.has(a.liteapiId)) - Number(known.has(b.liteapiId)) ||
        (known.has(a.liteapiId) ? age(a) - age(b) : (b.rating ?? 0) - (a.rating ?? 0) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0)),
    );
  const deadline = clock() + DETAILS_TIME_BUDGET_MS;
  const detailsFailed: string[] = [];
  const details = new Map<string, HotelDetails>();
  await mapLimited(needDetails.slice(0, opts.detailsPerRun ?? DETAILS_PER_RUN), DETAILS_CONCURRENCY, async (h) => {
    if (clock() > deadline) return;
    try {
      details.set(h.liteapiId, await hotelDetails(h.liteapiId, opts));
    } catch {
      detailsFailed.push(h.name);
    }
  });

  const stamp = now.toISOString();
  const rows: HotelUpsert[] = feed.map((h) => {
    const row: HotelUpsert = {
      liteapi_id: h.liteapiId,
      slug: known.get(h.liteapiId)?.slug ?? newSlugs.get(h.liteapiId)!,
      name: h.name,
      kind: h.kind,
      hotel_type_id: h.hotelTypeId,
      city: h.city,
      governorate_auto: h.governorate,
      destination_slug: h.destinationSlug,
      stars: h.stars,
      rating: h.rating,
      review_count: h.reviewCount,
      address: h.address,
      lat: h.lat,
      lng: h.lng,
      chain: h.chain,
      in_feed: true,
      updated_at: stamp,
    };
    const d = details.get(h.liteapiId);
    if (d && d.photos.length) {
      Object.assign(row, {
        description: d.description,
        photos: d.photos,
        photo_captions: d.photoCaptions,
        facilities: d.facilities,
        checkin_time: d.checkinTime,
        checkout_time: d.checkoutTime,
        synced_at: stamp,
      });
    } else if (!known.has(h.liteapiId)) {
      // A new stay whose details failed or must wait: what the list had,
      // fetched by a later sync (synced_at stays old, so it counts as stale).
      Object.assign(row, {
        description: d?.description.length ? d.description : descriptionParagraphs(h.descriptionHtml),
        photos: h.photo ? [h.photo] : [],
        facilities: d?.facilities ?? [],
        synced_at: new Date(0).toISOString(),
      });
    }
    return row;
  });

  await store.upsert(rows);
  const dropped = await store.markOutOfFeed(feed.map((h) => h.liteapiId));

  return {
    inFeed: feed.length,
    added: feed.filter((h) => !known.has(h.liteapiId)).map((h) => h.name),
    addedSlugs: feed.filter((h) => !known.has(h.liteapiId)).map((h) => newSlugs.get(h.liteapiId)!),
    dropped,
    detailsFetched: details.size,
    detailsFailed,
    detailsWaiting: needDetails.length - details.size,
    byKind: {
      hotel: feed.filter((h) => h.kind === "hotel").length,
      dar: feed.filter((h) => h.kind === "dar").length,
      home: feed.filter((h) => h.kind === "home").length,
    },
  };
}
