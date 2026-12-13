// Live hotel prices from Nuitee (LiteAPI).
//
//   - minRates: the cheapest price of each hotel for one stay, for the cards
//     on the homepage and /listings (POST /hotels/min-rates). Its `price` is
//     the cheapest offerRetailRate that /hotels/rates gives for the same stay,
//     i.e. what the white-label Book page charges; suggestedSellingPrice is a
//     few cents higher and is not used.
//   - hotelRates: the room offers of one hotel for the dates and guests a
//     guest picks on the hotel's page (POST /hotels/rates by hotelIds).
//
// Both are cached for 15 minutes, so page views don't each cost a supplier
// search (it keeps the look-to-book ratio down).

import { SupplierError, bookingUrlFor, buildOccupancies } from "../planner/liteapi.ts";
import { MAX_NIGHTS, nightsBetween, roundEur } from "../planner/geo.ts";
import { TtlCache, stableKey } from "../planner/ttl-cache.ts";

const MIN_RATES_URL = "https://api.liteapi.travel/v3.0/hotels/min-rates";
const RATES_URL = "https://api.liteapi.travel/v3.0/hotels/rates";
const TTL_MS = 15 * 60 * 1000;

export const MAX_PRICE_IDS = 30;
export const MAX_ADULTS = 8;
export const MAX_CHILDREN = 6;

export type Stay = {
  checkin: string;
  checkout: string;
  adults: number;
  childrenAges: number[];
};

export type PriceOptions = {
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Today in Tunisia, as YYYY-MM-DD. */
export function todayInTunis(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });
}

/** The stay behind a card's "from" price: 2 adults, 1 night, two weeks out. */
export function cardStay(today: string): Stay {
  const checkin = addDays(today, 14);
  return { checkin, checkout: addDays(checkin, 1), adults: 2, childrenAges: [] };
}

/** A stay a guest asked for, or the reason it can't be searched. */
export function checkStay(stay: Stay, today: string): string | null {
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRe.test(stay.checkin) || !dateRe.test(stay.checkout)) return "Pick your dates.";
  const nights = nightsBetween(stay.checkin, stay.checkout);
  if (!Number.isFinite(nights) || addDays(stay.checkin, 0) !== stay.checkin || addDays(stay.checkout, 0) !== stay.checkout) {
    return "Pick your dates.";
  }
  if (stay.checkin < today) return "Check-in can't be in the past.";
  if (stay.checkin > addDays(today, 500)) return "Pick a check-in within the next 16 months.";
  if (nights < 1) return "Check-out must be after check-in.";
  if (nights > MAX_NIGHTS) return `A stay can be at most ${MAX_NIGHTS} nights.`;
  if (!Number.isInteger(stay.adults) || stay.adults < 1 || stay.adults > MAX_ADULTS) return `Between 1 and ${MAX_ADULTS} adults.`;
  if (stay.childrenAges.length > MAX_CHILDREN) return `At most ${MAX_CHILDREN} children.`;
  if (stay.childrenAges.some((a) => !Number.isInteger(a) || a < 0 || a > 17)) return "Children's ages are 0 to 17.";
  return null;
}

async function post(url: string, body: unknown, opts: PriceOptions): Promise<unknown> {
  const res = await (opts.fetchImpl ?? fetch)(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "X-API-Key": opts.apiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 9000),
  });
  // The body can echo the request; only the status is reported.
  if (!res.ok) throw new SupplierError(`LiteAPI answered ${res.status}`, res.status);
  const json: unknown = await res.json();
  const flag = obj(json)?.sandbox;
  if (typeof flag === "boolean") lastSandboxFlag = flag;
  return json;
}

// --- which LiteAPI key the site runs on ---------------------------------------

/** LiteAPI's own `sandbox` flag from the last rates answer this instance got. */
let lastSandboxFlag: boolean | null = null;

export type LiteapiMode = {
  /** From the key's prefix only (sand_ / prod_); the key itself is never read out. */
  key: "sandbox" | "live" | "unknown" | "missing";
  /** LiteAPI's `sandbox` field on the last answer, or null before any. */
  lastResponseSandbox: boolean | null;
};

export function liteapiMode(apiKey: string | undefined): LiteapiMode {
  const key = !apiKey
    ? "missing"
    : apiKey.startsWith("sand_")
      ? "sandbox"
      : apiKey.startsWith("prod_")
        ? "live"
        : "unknown";
  return { key, lastResponseSandbox: lastSandboxFlag };
}

function baseBody(stay: Stay) {
  return {
    checkin: stay.checkin,
    checkout: stay.checkout,
    currency: "EUR",
    guestNationality: "FR",
    occupancies: buildOccupancies(stay.adults, stay.childrenAges),
    // Seconds LiteAPI waits for its suppliers, kept under our own timeout.
    timeout: 6,
  };
}

// --- cheapest price per hotel ------------------------------------------------

/** hotelId -> the stay's cheapest total in EUR, for the hotels that answered. */
export function parseMinRates(json: unknown): Map<string, number> {
  const out = new Map<string, number>();
  for (const entry of arr(obj(json)?.data)) {
    const e = obj(entry);
    const id = str(e?.hotelId);
    const price = num(e?.price);
    if (id && price !== null && price > 0) out.set(id, roundEur(price));
  }
  return out;
}

// One entry per hotel and stay, so the homepage and /listings share them.
// null is cached too: "no availability" is an answer.
const minCache = new TtlCache<number | null>(TTL_MS, 2000);

/**
 * The cheapest total for the stay, per hotel: null when the hotel has no
 * availability. Throws SupplierError when Nuitee can't be reached.
 */
export async function minRates(ids: string[], stay: Stay, opts: PriceOptions): Promise<Record<string, number | null>> {
  const unique = [...new Set(ids)].slice(0, MAX_PRICE_IDS);
  const stayKey = stableKey(stay);
  const result: Record<string, number | null> = {};
  const missing: string[] = [];
  for (const id of unique) {
    const hit = minCache.get(`${stayKey}|${id}`);
    if (hit === undefined) missing.push(id);
    else result[id] = hit;
  }
  if (missing.length) {
    const prices = parseMinRates(await post(MIN_RATES_URL, { ...baseBody(stay), hotelIds: missing }, opts));
    for (const id of missing) {
      const price = prices.get(id) ?? null;
      minCache.set(`${stayKey}|${id}`, price);
      result[id] = price;
    }
  }
  return result;
}

// --- one hotel's offers ------------------------------------------------------

export type HotelOffer = {
  room: string;
  board: string | null;
  totalEur: number;
  /** Taxes the hotel collects at the property, on top of the total. */
  payLocallyEur: number;
  refundable: boolean;
  /** Free cancellation before this time (GMT, "YYYY-MM-DD HH:MM:SS"), when refundable. */
  freeCancelUntil: string | null;
};

export type HotelRates = {
  nights: number;
  /** Cheapest first, at most MAX_OFFERS, one per room, board and terms. */
  offers: HotelOffer[];
  bookingUrl: string | null;
};

const MAX_OFFERS = 6;

/** Every offer for the hotel in a /hotels/rates answer, with its offer id. */
function roomTypeOffers(json: unknown, hotelId: string): (HotelOffer & { offerId: string | null })[] {
  const entry = arr(obj(json)?.data).map(obj).find((e) => str(e?.hotelId) === hotelId);
  const offers: (HotelOffer & { offerId: string | null })[] = [];
  for (const rt of arr(entry?.roomTypes)) {
    const roomType = obj(rt);
    if (!roomType) continue;
    const rates = arr(roomType.rates).map(obj).filter((r): r is Json => !!r);
    const total = num(obj(roomType.offerRetailRate)?.amount);
    if (total === null || total <= 0 || rates.length === 0) continue;

    let payLocally = 0;
    for (const r of rates) {
      for (const tax of arr(obj(r.retailRate)?.taxesAndFees)) {
        const t = obj(tax);
        if (t && t.included === false) payLocally += num(t.amount) ?? 0;
      }
    }
    const refundable = rates.every((r) => str(obj(r.cancellationPolicies)?.refundableTag) === "RFN");
    // The earliest penalty time across the rooms: free to cancel before it.
    const cancelTimes = rates
      .flatMap((r) => arr(obj(r.cancellationPolicies)?.cancelPolicyInfos))
      .map((p) => str(obj(p)?.cancelTime))
      .filter((t): t is string => !!t && /^\d{4}-\d{2}-\d{2}/.test(t))
      .sort();
    const first = rates[0]!;
    offers.push({
      offerId: str(roomType.offerId),
      room: str(first.name) ?? "Room",
      board: str(first.boardName),
      totalEur: roundEur(total),
      payLocallyEur: roundEur(payLocally),
      refundable,
      freeCancelUntil: refundable ? (cancelTimes[0] ?? null) : null,
    });
  }
  return offers;
}

export function parseHotelRates(json: unknown, hotelId: string): HotelOffer[] {
  // Offer ids stay on the server: they expire, and the Book link finds a fresh one.
  const offers: HotelOffer[] = roomTypeOffers(json, hotelId).map((o) => ({
    room: o.room,
    board: o.board,
    totalEur: o.totalEur,
    payLocallyEur: o.payLocallyEur,
    refundable: o.refundable,
    freeCancelUntil: o.freeCancelUntil,
  }));
  offers.sort((a, b) => a.totalEur - b.totalEur || Number(b.refundable) - Number(a.refundable));
  const seen = new Set<string>();
  return offers
    .filter((o) => {
      const key = `${o.room.toLowerCase()}|${o.board ?? ""}|${o.refundable}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_OFFERS);
}

const ratesCache = new TtlCache<HotelOffer[]>(TTL_MS, 500);

/** One hotel's offers for a stay, with the white-label Book link. */
export async function hotelRates(
  hotelId: string,
  stay: Stay,
  opts: PriceOptions & { bookingUrlTemplate?: string },
): Promise<HotelRates> {
  const key = stableKey({ hotelId, stay });
  let offers = ratesCache.get(key);
  if (!offers) {
    offers = parseHotelRates(
      await post(RATES_URL, { ...baseBody(stay), hotelIds: [hotelId] }, opts),
      hotelId,
    );
    ratesCache.set(key, offers);
  }
  return {
    nights: nightsBetween(stay.checkin, stay.checkout),
    offers,
    bookingUrl: bookingUrlFor(opts.bookingUrlTemplate, hotelId, stay),
  };
}

// --- straight to one room's checkout ------------------------------------------

export type BookableOffer = { offerId: string; room: string; board: string | null; refundable: boolean; totalEur: number };

/** The hotel's offers that can be booked by id, cheapest first. */
export function parseBookableOffers(json: unknown, hotelId: string): BookableOffer[] {
  return roomTypeOffers(json, hotelId)
    .filter((o): o is typeof o & { offerId: string } => !!o.offerId)
    .map(({ offerId, room, board, refundable, totalEur }) => ({ offerId, room, board, refundable, totalEur }))
    .sort((a, b) => a.totalEur - b.totalEur);
}

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * The offer to book for what the plan or page priced: the cheapest with the
 * same room, board and cancellation terms. Without a room name (plans saved
 * before rooms were kept) the same board and terms will do. Null when nothing
 * matches: the guest then chooses on the hotel's page rather than being sent
 * to a room they did not see priced.
 */
export function pickOffer(
  offers: BookableOffer[],
  want: { room?: string | null; board?: string | null; refundable?: boolean | null },
): BookableOffer | null {
  return (
    offers.find(
      (o) =>
        (!want.room || norm(o.room) === norm(want.room)) &&
        (!want.board || norm(o.board) === norm(want.board)) &&
        (typeof want.refundable !== "boolean" || o.refundable === want.refundable),
    ) ?? null
  );
}

/** The hotel's offers now, never cached: an offer id is only good for a while. */
export async function freshOffers(hotelId: string, stay: Stay, opts: PriceOptions): Promise<BookableOffer[]> {
  return parseBookableOffers(await post(RATES_URL, { ...baseBody(stay), hotelIds: [hotelId] }, opts), hotelId);
}

/**
 * The white-label checkout for one offer: /booking?offerId=, which Nuitee's
 * site prebooks itself and opens with that room and rate. Built on the
 * origin of LITEAPI_WHITELABEL_URL (an origin or a template); https only.
 */
export function checkoutUrlFor(template: string | undefined, offerId: string): string | null {
  if (!template) return null;
  try {
    const origin = new URL(template.replace(/\{[a-zA-Z]+\}/g, "x")).origin;
    if (!origin.startsWith("https://")) return null;
    return `${origin}/booking?offerId=${encodeURIComponent(offerId)}&currency=EUR&language=en`;
  } catch {
    return null;
  }
}
