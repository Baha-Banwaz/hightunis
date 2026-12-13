// LiteAPI (Nuitée) hotel rates: POST /v3.0/hotels/rates.
//
// Always searched by the destination's coordinates and radius, never by
// cityName: Djerba's hotels are listed under Midoun, Mezraia, Houmt Souk and
// so on, so a city search misses most of the island.
//
// The response parsing below is deliberately defensive (several spellings
// accepted for the hotel-data fields) because it was written without a live
// response to hand. scripts/try-search-hotels.ts prints the raw keys of a
// real response so the mapping can be confirmed.

import { createHash } from "node:crypto";
import type { Destination } from "./types.ts";
import type { HotelItem } from "./ledger.ts";
import { haversineMeters, nightsBetween, roundEur } from "./geo.ts";
import { TtlCache, stableKey } from "./ttl-cache.ts";

export const LITEAPI_RATES_URL = "https://api.liteapi.travel/v3.0/hotels/rates";

/** Guest houses, dars, villas and similar, for guests who want character over a resort. */
export const CHARACTER_HOTEL_TYPE_IDS = [216, 208, 227, 213, 250, 220, 222, 223, 252, 278];

export type HotelStyle = "any" | "boutique" | "resort" | "guesthouse_dar_villa";

export type HotelSearchParams = {
  destination: Destination;
  checkin: string;
  checkout: string;
  adults: number;
  childrenAges: number[];
  style: HotelStyle;
  /** Free-text wishes for LiteAPI's aiSearch. Always sent with coordinates. */
  wishes?: string;
  guestNationality?: string;
};

export type HotelSearchOptions = {
  apiKey: string;
  timeoutMs?: number;
  /**
   * The LiteAPI white-label booking page, if HighTunis has one. Either a
   * template with {hotelId} {checkin} {checkout} {adults} {children}
   * placeholders, or a bare origin, to which /hotels/{hotelId}?... is added.
   */
  bookingUrlTemplate?: string;
  /**
   * Margin, in percent, asked of LiteAPI on top of net rates. Left out by
   * default, so LiteAPI applies the account's default Markup (Connect ->
   * Commission), which the white-label storefront also uses: the plan then
   * matches the Book page.
   */
  marginPercent?: number;
  fetchImpl?: typeof fetch;
};

/**
 * LITEAPI_MARGIN_PERCENT as a number from 0 to 100, or undefined when it is
 * unset or not a valid number (then LiteAPI's account default applies).
 */
export function parseMarginPercent(raw: string | undefined): number | undefined {
  const text = raw?.trim();
  if (!text) return undefined;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : undefined;
}
const TOP_N = 5;

/** One room per two adults; children shared out across the rooms. */
export function buildOccupancies(adults: number, childrenAges: number[]) {
  const rooms = Math.max(1, Math.ceil(adults / 2));
  const occupancies = Array.from({ length: rooms }, (_, i) => ({
    adults: Math.floor(adults / rooms) + (i < adults % rooms ? 1 : 0),
    children: [] as number[],
  }));
  childrenAges.forEach((age, i) => occupancies[i % rooms]!.children.push(age));
  return occupancies;
}

export function buildRatesBody(p: HotelSearchParams, marginPercent?: number) {
  const body: Record<string, unknown> = {
    checkin: p.checkin,
    checkout: p.checkout,
    currency: "EUR",
    guestNationality: p.guestNationality ?? "FR",
    occupancies: buildOccupancies(p.adults, p.childrenAges),
    latitude: p.destination.lat,
    longitude: p.destination.lng,
    radius: p.destination.radius_m,
    maxRatesPerHotel: 1,
    includeHotelData: true,
    // Seconds LiteAPI waits for its suppliers, kept under our own timeout.
    timeout: 6,
  };
  if (marginPercent !== undefined) body.margin = marginPercent;
  if (p.style === "guesthouse_dar_villa") body.hotelTypeIds = CHARACTER_HOTEL_TYPE_IDS;
  const wishes = p.wishes?.trim();
  if (wishes) body.aiSearch = wishes.slice(0, 200);
  return body;
}

// --- response parsing -------------------------------------------------------

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (...vals: unknown[]): number | null => {
  for (const v of vals) {
    const n = typeof v === "string" ? Number(v) : v;
    if (typeof n === "number" && Number.isFinite(n)) return n;
  }
  return null;
};
const str = (...vals: unknown[]): string | null => {
  for (const v of vals) if (typeof v === "string" && v.trim()) return v.trim();
  return null;
};

/** Sums [{amount, currency}] or reads {amount}. EUR only: we ask for EUR. */
function amountOf(v: unknown): number | null {
  const single = obj(v);
  if (single) return num(single.amount);
  const list = arr(v);
  if (list.length === 0) return null;
  let total = 0;
  for (const entry of list) {
    const a = num(obj(entry)?.amount);
    if (a === null) return null;
    total += a;
  }
  return total;
}

/**
 * A link to the hotel's page on the LiteAPI (Nuitee) white-label site, with
 * the dates and rooms filled in. Per Nuitee's "Deeplinking to Whitelabel"
 * guide (docs.nuitee.com/docs/deeplinking-to-whitelabel): the hotel details
 * page is /hotels/{hotelId}, rooms and guests go in `occupancies` as
 * base64(JSON.stringify([{adults, children}])), and `currency` is a global
 * parameter that otherwise defaults to USD.
 *
 * `template` is normally the site's origin (https://hightunis.nuitee.link or
 * a custom domain). A template with {hotelId} {checkin} {checkout}
 * {occupancies} {adults} {children} placeholders is also accepted.
 */
export function bookingUrlFor(
  template: string | undefined,
  hotelId: string,
  p: Pick<HotelSearchParams, "checkin" | "checkout" | "adults" | "childrenAges">,
): string | null {
  if (!template) return null;
  const occupancies = Buffer.from(JSON.stringify(buildOccupancies(p.adults, p.childrenAges))).toString("base64");
  const values: Record<string, string> = {
    hotelId: encodeURIComponent(hotelId),
    checkin: p.checkin,
    checkout: p.checkout,
    occupancies: encodeURIComponent(occupancies),
    adults: String(p.adults),
    children: p.childrenAges.join(","),
  };
  let url = template.includes("{")
    ? template.replace(/\{(hotelId|checkin|checkout|occupancies|adults|children)\}/g, (_m, k: string) => values[k] ?? "")
    : `${template.replace(/\/+$/, "")}/hotels/${values.hotelId}?checkin=${p.checkin}&checkout=${p.checkout}&occupancies=${values.occupancies}&currency=EUR`;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    url = parsed.toString();
  } catch {
    return null;
  }
  return url;
}

type Candidate = HotelItem & { luxury: boolean };

/**
 * Turns a /hotels/rates response into at most five hotels, best first.
 *
 *   - hotels with no hotel data are dropped (nothing to show a guest);
 *   - hotels outside the destination radius are dropped (haversine), when
 *     the hotel data carries coordinates;
 *   - the price shown is the retail rate, as on the white-label storefront;
 *   - refundable (RFN) rates rank first, then rating >= 8.5 or 5 stars,
 *     then rating.
 */
/**
 * A short, stable ref for an offer. LiteAPI offerIds are opaque strings of
 * 1,000+ characters; sending them to the model cost thousands of tokens per
 * search and the model then had to copy them back out exactly. Ten hex
 * characters of a hash are unique enough within one conversation, and nothing
 * else needs the offerId: booking goes through the white-label link, which is
 * built from the hotel id.
 */
export function hotelRef(offerId: string): string {
  return `hotel:${createHash("sha256").update(offerId).digest("hex").slice(0, 10)}`;
}

export function parseRatesResponse(json: unknown, p: HotelSearchParams, bookingUrlTemplate?: string): HotelItem[] {
  const root = obj(json) ?? {};
  const hotelData = new Map<string, Json>();
  for (const h of arr(root.hotels)) {
    const hotel = obj(h);
    const id = str(hotel?.id, hotel?.hotelId);
    if (hotel && id) hotelData.set(id, hotel);
  }

  const nights = nightsBetween(p.checkin, p.checkout);
  const candidates: Candidate[] = [];

  for (const entry of arr(root.data)) {
    const e = obj(entry);
    const hotelId = str(e?.hotelId);
    if (!e || !hotelId) continue;
    const hotel = hotelData.get(hotelId) ?? obj(e.hotel);
    const name = str(hotel?.name);
    if (!hotel || !name) continue; // no hotel data

    const location = obj(hotel.location);
    const lat = num(hotel.latitude, location?.latitude, location?.lat);
    const lng = num(hotel.longitude, location?.longitude, location?.lng);
    let distanceKm: number | null = null;
    if (lat !== null && lng !== null) {
      const d = haversineMeters(p.destination.lat, p.destination.lng, lat, lng);
      if (d > p.destination.radius_m) continue; // outside the radius
      distanceKm = Math.round(d / 100) / 10;
    }

    const roomType = obj(arr(e.roomTypes)[0]);
    const offerId = str(roomType?.offerId);
    if (!roomType || !offerId) continue;
    const rates = arr(roomType.rates).map(obj).filter((r): r is Json => !!r);
    const firstRate = rates[0];

    const retail =
      amountOf(roomType.offerRetailRate) ??
      (rates.length ? rates.reduce<number | null>((sum, r) => {
        const a = amountOf(obj(r.retailRate)?.total);
        return sum === null || a === null ? null : sum + a;
      }, 0) : null);
    if (retail === null || retail <= 0) continue;

    let payLocally = 0;
    for (const r of rates) {
      for (const tax of arr(obj(r.retailRate)?.taxesAndFees)) {
        const t = obj(tax);
        if (t && t.included === false) payLocally += num(t.amount) ?? 0;
      }
    }

    const refundable =
      rates.length > 0 &&
      rates.every((r) => str(obj(r.cancellationPolicies)?.refundableTag, r.refundableTag) === "RFN");

    // LiteAPI sends 0 for "no stars" and "no rating yet".
    const positive = (n: number | null) => (n !== null && n > 0 ? n : null);
    const stars = positive(num(hotel.stars, hotel.starRating, hotel.hotelStars, hotel.star_rating));
    const rating = positive(num(hotel.rating, hotel.reviewScore, hotel.guestRating));
    const reviews = num(hotel.reviewCount, hotel.review_count, hotel.reviewsCount, hotel.numberOfReviews);
    const photo = str(hotel.main_photo, hotel.mainPhoto, hotel.thumbnail, obj(arr(hotel.hotelImages)[0])?.url);

    candidates.push({
      kind: "hotel",
      ref: hotelRef(offerId),
      hotelId,
      name,
      destination: p.destination.slug,
      stars,
      rating,
      reviews,
      room: str(firstRate?.name, roomType.name),
      board: str(firstRate?.boardName, firstRate?.boardType),
      refundable,
      checkin: p.checkin,
      checkout: p.checkout,
      nights,
      // The retail rate: what the guest pays on the white-label storefront,
      // so the plan matches the Book page. LiteAPI's suggestedSellingPrice
      // (the hotel's public price) is often higher and is not used.
      totalEur: roundEur(retail),
      payLocallyEur: roundEur(payLocally),
      photo: photo && /^https:\/\//i.test(photo) ? photo : null,
      distanceKm,
      bookingUrl: bookingUrlFor(bookingUrlTemplate, hotelId, p),
      luxury: (rating !== null && rating >= 8.5) || stars === 5,
    });
  }

  candidates.sort(
    (a, b) =>
      Number(b.refundable) - Number(a.refundable) ||
      Number(b.luxury) - Number(a.luxury) ||
      (b.rating ?? 0) - (a.rating ?? 0) ||
      a.totalEur - b.totalEur,
  );

  return candidates.slice(0, TOP_N).map((candidate) => {
    const item: HotelItem & { luxury?: boolean } = { ...candidate };
    delete item.luxury;
    return item;
  });
}

// --- the call ----------------------------------------------------------------

const cache = new TtlCache<HotelItem[]>(15 * 60 * 1000);

export class SupplierError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "SupplierError";
    this.status = status;
  }
}

export async function searchHotels(p: HotelSearchParams, opts: HotelSearchOptions): Promise<HotelItem[]> {
  const body = buildRatesBody(p, opts.marginPercent);
  const key = stableKey({ body, booking: opts.bookingUrlTemplate ?? null });
  const hit = cache.get(key);
  if (hit) return hit;

  const doFetch = opts.fetchImpl ?? fetch;
  const res = await doFetch(LITEAPI_RATES_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-API-Key": opts.apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
  });

  if (!res.ok) {
    // The body can echo the request; keep it out of anything the model sees.
    throw new SupplierError(`LiteAPI answered ${res.status}`, res.status);
  }

  const json: unknown = await res.json();
  const hotels = parseRatesResponse(json, p, opts.bookingUrlTemplate);
  cache.set(key, hotels);
  return hotels;
}
