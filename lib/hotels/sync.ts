// Brings public.hotels in line with Nuitee: once a day (Vercel cron) and on
// "Sync now" in the admin. Names, ratings and the list refresh every time;
// descriptions, photos and facilities for new hotels, and every 7 days for
// the rest. Prices are never stored: pages ask Nuitee live (prices.ts).
//
// The admin's choices (featured, order, hidden) are never touched. A hotel
// that stops matching the filters is kept with them and only leaves the site
// (in_feed = false), so it comes back as it was if it matches again.

import type { Destination } from "../planner/types.ts";
import { assignSlugs, descriptionParagraphs, mergeFeeds, type FeedHotel, type HotelDetails } from "./content.ts";
import { hotelDetails, listFeedHotels, type ContentOptions } from "./liteapi-content.ts";

const DETAILS_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const DETAILS_CONCURRENCY = 2;

/** A row of public.hotels as the sync reads it. */
export type StoredHotel = { liteapi_id: string; slug: string; synced_at: string; photos: string[] | null; in_feed: boolean };

/** What the sync writes: every Nuitee column, none of the admin's. */
export type HotelUpsert = {
  liteapi_id: string;
  slug: string;
  name: string;
  city: string | null;
  destination_slug: string;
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
  facilities?: string[];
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
  dropped: string[];
  detailsFetched: number;
  detailsFailed: string[];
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

export async function syncHotels(
  destinations: Destination[],
  store: HotelStore,
  opts: ContentOptions & { now?: Date },
): Promise<SyncResult> {
  const now = opts.now ?? new Date();
  // Every destination must answer: a failed list would otherwise take its
  // hotels off the site until the next sync.
  let feeds: FeedHotel[][];
  try {
    feeds = await Promise.all(destinations.map((d) => listFeedHotels(d, opts)));
  } catch (err) {
    throw new SyncAborted(`The hotel list could not be read from Nuitee (${err instanceof Error ? err.message : "error"}). Nothing was changed.`);
  }
  const feed = mergeFeeds(feeds);
  if (feed.length === 0) throw new SyncAborted("Nuitee returned no hotels for any destination. Nothing was changed.");

  const [existing, estateSlugs] = await Promise.all([store.existing(), store.estateSlugs()]);
  const known = new Map(existing.map((h) => [h.liteapi_id, h]));

  // Existing hotels keep their slug (links and search results stay valid).
  const taken = new Set([...estateSlugs, ...existing.map((h) => h.slug)]);
  const newSlugs = assignSlugs(feed.filter((h) => !known.has(h.liteapiId)), taken);

  const stale = (h: StoredHotel | undefined) =>
    !h || !h.photos?.length || now.getTime() - new Date(h.synced_at).getTime() > DETAILS_MAX_AGE_MS;
  const needDetails = feed.filter((h) => stale(known.get(h.liteapiId)));
  const detailsFailed: string[] = [];
  const details = new Map<string, HotelDetails>();
  await mapLimited(needDetails, DETAILS_CONCURRENCY, async (h) => {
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
      city: h.city,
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
      Object.assign(row, { description: d.description, photos: d.photos, facilities: d.facilities, synced_at: stamp });
    } else if (!known.has(h.liteapiId)) {
      // A new hotel whose details failed: what the list had, retried next sync
      // (synced_at stays old, so it counts as stale).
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
    dropped,
    detailsFetched: details.size,
    detailsFailed,
  };
}
