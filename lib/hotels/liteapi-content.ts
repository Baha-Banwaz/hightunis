// The Nuitee (LiteAPI) content calls: the list of Tunisia's stays, and one
// stay's details. Parsing and the choice of stays are in content.ts.

import type { Destination } from "../planner/types.ts";
import { SupplierError } from "../planner/liteapi.ts";
import { LIST_MIN_RATING, STAY_TYPES, parseDetails, parseStays, type FeedHotel, type HotelDetails } from "./content.ts";

const BASE = "https://api.liteapi.travel/v3.0";

export type ContentOptions = {
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Multiplies the retry waits; 0 in tests. */
  retryDelayScale?: number;
  /** Retries on 429 and 5xx, up to 3 (the default). 0 for a call a guest is waiting on. */
  retries?: number;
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
    const delay = attempt < (opts.retries ?? RETRY_DELAYS_MS.length) ? RETRY_DELAYS_MS[attempt] : undefined;
    // The body can echo the request; only the status is reported.
    if (!retryable || delay === undefined) throw new SupplierError(`LiteAPI answered ${res.status}`, res.status);
    await new Promise((r) => setTimeout(r, opts.retryDelayScale === 0 ? 0 : delay * (opts.retryDelayScale ?? 1)));
  }
}

const PAGE_SIZE = 1000;
const MAX_PAGES = 5;

/**
 * Every candidate stay in Tunisia: one countrywide list, filtered by Nuitee
 * to our kinds of stay and the lowest rating any rule accepts (about 600
 * entries, one page). Pages through `total` in case it ever grows.
 */
export async function listCountryStays(destinations: readonly Destination[], opts: ContentOptions): Promise<FeedHotel[]> {
  const entries: unknown[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({
      countryCode: "TN",
      hotelTypeIds: Object.values(STAY_TYPES).flat().join(","),
      minRating: String(LIST_MIN_RATING),
      limit: String(PAGE_SIZE),
      offset: String(page * PAGE_SIZE),
      timeout: "20",
    });
    const json = (await getJson(`/data/hotels?${params}`, { ...opts, timeoutMs: opts.timeoutMs ?? 25000 })) as { data?: unknown; total?: unknown };
    const data = Array.isArray(json?.data) ? json.data : [];
    entries.push(...data);
    const total = typeof json?.total === "number" ? json.total : 0;
    if (data.length < PAGE_SIZE || entries.length >= total) break;
  }
  return parseStays(entries, destinations);
}

/**
 * One hotel's description, photos and facilities. With a language ("fr"),
 * Nuitee answers in it where it has the text; the translation job asks for
 * the French description this way before using Claude.
 */
export async function hotelDetails(liteapiId: string, opts: ContentOptions & { language?: string }): Promise<HotelDetails> {
  const params = new URLSearchParams({ hotelId: liteapiId, timeout: "10" });
  if (opts.language) params.set("language", opts.language);
  return parseDetails(await getJson(`/data/hotel?${params}`, opts));
}
