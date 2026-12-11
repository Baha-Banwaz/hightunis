// The Nuitee (LiteAPI) content calls: the hotel list for one destination,
// and one hotel's details. Parsing is in content.ts.

import type { Destination } from "../planner/types.ts";
import { SupplierError } from "../planner/liteapi.ts";
import { FEED_FILTER, parseDetails, parseFeed, type FeedHotel, type HotelDetails } from "./content.ts";

const BASE = "https://api.liteapi.travel/v3.0";

export type ContentOptions = {
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Multiplies the retry waits; 0 in tests. */
  retryDelayScale?: number;
};

const RETRY_DELAYS_MS = [800, 2000, 4000];

/**
 * A GET, retried on 429 and 5xx: Nuitee throttles bursts of content calls
 * (a first sync asks for every hotel's details).
 */
async function getJson(path: string, opts: ContentOptions): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const res = await (opts.fetchImpl ?? fetch)(`${BASE}${path}`, {
      headers: { Accept: "application/json", "X-API-Key": opts.apiKey },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15000),
    });
    if (res.ok) return res.json();
    const retryable = res.status === 429 || res.status >= 500;
    const delay = RETRY_DELAYS_MS[attempt];
    // The body can echo the request; only the status is reported.
    if (!retryable || delay === undefined) throw new SupplierError(`LiteAPI answered ${res.status}`, res.status);
    await new Promise((r) => setTimeout(r, opts.retryDelayScale === 0 ? 0 : delay * (opts.retryDelayScale ?? 1)));
  }
}

/** The hotels the site shows in one destination. */
export async function listFeedHotels(destination: Destination, opts: ContentOptions): Promise<FeedHotel[]> {
  const params = new URLSearchParams({
    latitude: String(destination.lat),
    longitude: String(destination.lng),
    radius: String(Math.max(1000, destination.radius_m)),
    starRating: FEED_FILTER.starRating,
    minRating: String(FEED_FILTER.minRating),
    limit: "1000",
    timeout: "10",
  });
  return parseFeed(await getJson(`/data/hotels?${params}`, opts), destination);
}

/** One hotel's description, photos and facilities. */
export async function hotelDetails(liteapiId: string, opts: ContentOptions): Promise<HotelDetails> {
  return parseDetails(await getJson(`/data/hotel?${new URLSearchParams({ hotelId: liteapiId, timeout: "10" })}`, opts));
}
