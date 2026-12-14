// Stays from Nuitee (LiteAPI): which ones the site shows, and what it shows
// about them. Pure functions over the API's JSON, so they are tested without
// the network (content.test.ts); the calls live in liteapi-content.ts.
//
// The list is automatic and covers all of Tunisia. Three kinds of stay, each
// with its own bar:
//   hotel  hotels, resorts, aparthotels    4+ stars, rated 8.5+, 50+ reviews
//   dar    dars, riads, guest houses, B&Bs rated 8.5+, 20+ reviews
//   home   villas, holiday homes           rated 9+, 10+ reviews; shown on
//          request (Nuitee lists them, but can almost never book them)
// A governorate with fewer than 3 stays over those bars also gets its best
// hotels and dars rated 7.5+ (10+ reviews), up to 3, so no region that has
// anything decent is left empty.

import type { Destination } from "../planner/types.ts";
import { haversineMeters } from "../planner/geo.ts";
import { governorateOf } from "./governorates.ts";

export type StayKind = "hotel" | "dar" | "home";

/** Nuitee's hotelTypeId for each kind (GET /data/hotelTypes). */
export const STAY_TYPES: Record<StayKind, readonly number[]> = {
  hotel: [204, 206, 219], // Hotels, Resorts, Aparthotels
  dar: [216, 227, 208, 252, 224, 273], // Guest houses, Riads, B&Bs, Country houses, Luxury tents, Safari tents
  home: [213, 220, 250, 207], // Villas, Holiday homes, Private vacation homes, Residences
};

export const FEED_RULES: Record<StayKind, { minStars: number; minRating: number; minReviews: number }> = {
  hotel: { minStars: 4, minRating: 8.5, minReviews: 50 },
  dar: { minStars: 0, minRating: 8.5, minReviews: 20 },
  home: { minStars: 0, minRating: 9, minReviews: 10 },
};

/** The top-up for governorates with few stays: bookable kinds only. */
export const THIN_REGION = { below: 3, minRating: 7.5, minReviews: 10 } as const;

/** The lowest rating any rule accepts: Nuitee filters the list by it. */
export const LIST_MIN_RATING = THIN_REGION.minRating;

export const KIND_OF_TYPE = new Map<number, StayKind>(
  (Object.entries(STAY_TYPES) as [StayKind, readonly number[]][]).flatMap(([kind, ids]) => ids.map((id) => [id, kind] as const)),
);

/** One stay as the list endpoint (/data/hotels) describes it. */
export type FeedHotel = {
  liteapiId: string;
  name: string;
  kind: StayKind;
  /** Nuitee's hotelTypeId (204 hotels, 206 resorts, 227 riads, ...): the kind, in detail. */
  hotelTypeId: number | null;
  city: string | null;
  /** Null only for bad coordinates; such stays are never shown. */
  governorate: string | null;
  /** The planner destination it lies in, if any. */
  destinationSlug: string | null;
  stars: number | null;
  rating: number | null;
  reviewCount: number | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  chain: string | null;
  /** From the list: a single photo and the HTML description, until details arrive. */
  photo: string | null;
  descriptionHtml: string | null;
};

/** What the details endpoint (/data/hotel) adds. */
export type HotelDetails = {
  description: string[];
  photos: string[];
  /** Nuitee's caption of each photo ("pool", "building"), "" for none: same order as photos. */
  photoCaptions: string[];
  facilities: string[];
  /** "15:00": from when guests may check in, and until when they check out. Null when Nuitee doesn't say. */
  checkinTime: string | null;
  checkoutTime: string | null;
};

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (...vals: unknown[]): number | null => {
  for (const v of vals) {
    const n = typeof v === "string" && v.trim() ? Number(v) : v;
    if (typeof n === "number" && Number.isFinite(n)) return n;
  }
  return null;
};
const str = (...vals: unknown[]): string | null => {
  for (const v of vals) if (typeof v === "string" && v.trim()) return v.trim();
  return null;
};
/** Nuitee sends 0 for "no stars" and "no rating yet". */
const positive = (n: number | null) => (n !== null && n > 0 ? n : null);

/**
 * Photos the site may show: https on Nuitee's image CDN (cupid.travel), which
 * the CSP allows. main_photo sometimes points at a hotel's own website
 * (fourseasons.com, ...), which we neither allow nor want to hotlink.
 */
export function isShowablePhoto(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "cupid.travel" || u.hostname.endsWith(".cupid.travel"));
  } catch {
    return false;
  }
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Same name (ignoring case, accents, punctuation) and less than 1 km apart. */
function sameHotel(a: FeedHotel, b: FeedHotel): boolean {
  if (normalise(a.name) !== normalise(b.name)) return false;
  if (a.lat === null || a.lng === null || b.lat === null || b.lng === null) return normalise(a.city ?? "") === normalise(b.city ?? "");
  return haversineMeters(a.lat, a.lng, b.lat, b.lng) < 1000;
}

/**
 * Nuitee lists some hotels twice under two ids, sometimes with different
 * towns ("Djerba Midun" and "Midoun"): one entry per hotel, the one with more
 * reviews, in first-seen position.
 */
function dedupe(hotels: FeedHotel[]): FeedHotel[] {
  const out: FeedHotel[] = [];
  for (const h of hotels) {
    const i = out.findIndex((o) => sameHotel(o, h));
    if (i === -1) out.push(h);
    else if ((h.reviewCount ?? 0) > (out[i]!.reviewCount ?? 0)) out[i] = h;
  }
  return out;
}

/** The planner destination whose radius holds the point, the nearest if several. */
function destinationAt(lat: number | null, lng: number | null, destinations: readonly Pick<Destination, "slug" | "lat" | "lng" | "radius_m">[]): string | null {
  if (lat === null || lng === null) return null;
  let best: { slug: string; d: number } | null = null;
  for (const d of destinations) {
    const m = haversineMeters(lat, lng, d.lat, d.lng);
    if (m <= d.radius_m && (!best || m < best.d)) best = { slug: d.slug, d: m };
  }
  return best?.slug ?? null;
}

/**
 * The entries of /data/hotels as candidate stays: one of our kinds, not
 * deleted, with a photo we may show and a place in Tunisia. No quality bar
 * yet (selectFeed applies it).
 */
export function parseStays(entries: unknown, destinations: readonly Pick<Destination, "slug" | "lat" | "lng" | "radius_m">[] = []): FeedHotel[] {
  const stays: FeedHotel[] = [];
  for (const entry of arr(entries)) {
    const h = obj(entry);
    const liteapiId = str(h?.id);
    const name = str(h?.name);
    if (!h || !liteapiId || !name || h.deletedAt) continue;
    const kind = KIND_OF_TYPE.get(num(h.hotelTypeId) ?? -1);
    const photo = [h.main_photo, h.thumbnail].find(isShowablePhoto) ?? null;
    const lat = num(h.latitude, obj(h.location)?.latitude);
    const lng = num(h.longitude, obj(h.location)?.longitude);
    const governorate = governorateOf(lat, lng);
    if (!kind || !photo || !governorate) continue;
    stays.push({
      liteapiId,
      name,
      kind,
      hotelTypeId: num(h.hotelTypeId),
      city: str(h.city),
      governorate,
      destinationSlug: destinationAt(lat, lng, destinations),
      stars: positive(num(h.stars, h.starRating)),
      rating: positive(num(h.rating)),
      reviewCount: num(h.reviewCount),
      address: str(h.address),
      lat,
      lng,
      chain: str(h.chain) === "Not Available" ? null : str(h.chain),
      photo,
      descriptionHtml: str(h.hotelDescription),
    });
  }
  return stays;
}

const passes = (h: FeedHotel, r: { minStars?: number; minRating: number; minReviews: number }) =>
  (h.rating ?? 0) >= r.minRating && (h.reviewCount ?? 0) >= r.minReviews && (h.stars ?? 0) >= (r.minStars ?? 0);

const better = (a: FeedHotel, b: FeedHotel) => (b.rating ?? 0) - (a.rating ?? 0) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0);

/**
 * The stays the site shows: each kind over its bar, then the top-up for thin
 * governorates, without duplicates. In Nuitee's order, top-ups last.
 */
export function selectFeed(candidates: FeedHotel[]): FeedHotel[] {
  const strict = dedupe(candidates.filter((h) => passes(h, FEED_RULES[h.kind])));
  const perRegion = new Map<string, number>();
  for (const h of strict) perRegion.set(h.governorate!, (perRegion.get(h.governorate!) ?? 0) + 1);
  const chosen = new Set(strict.map((h) => h.liteapiId));
  const topUps = candidates
    .filter((h) => h.kind !== "home" && !chosen.has(h.liteapiId) && passes(h, THIN_REGION))
    .sort(better);
  const extra: FeedHotel[] = [];
  for (const h of topUps) {
    const n = perRegion.get(h.governorate!) ?? 0;
    if (n >= THIN_REGION.below) continue;
    if ([...strict, ...extra].some((o) => sameHotel(o, h))) continue;
    extra.push(h);
    perRegion.set(h.governorate!, n + 1);
  }
  return [...strict, ...extra];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…" };
function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** A heading line in a description: shown as a small title, not prose. */
export const HEADING_PREFIX = "## ";

/**
 * Nuitee's HTML description as plain paragraphs: never rendered as HTML.
 * Headings (<h2>, or a paragraph opening with <strong>…</strong><br>) become
 * their own entry, prefixed with "## ". Stock booking-site lines ("Book now
 * for an unforgettable stay!") are dropped.
 */
export function descriptionParagraphs(html: string | null | undefined): string[] {
  if (!html) return [];
  const text = html
    .replace(/\r/g, "")
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(h[1-6])[^>]*>([\s\S]*?)<\s*\/\s*\1\s*>/gi, (_m, _t, inner: string) => `\n\n${HEADING_PREFIX}${inner}\n\n`)
    .replace(/<\s*p[^>]*>\s*<\s*(strong|b)[^>]*>([\s\S]*?)<\s*\/\s*\1\s*>\s*<\s*br\s*\/?\s*>/gi, (_m, _t, inner: string) => `\n\n${HEADING_PREFIX}${inner}\n\n`)
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\s*\/?\s*(p|div|ul|ol|li|section)[^>]*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  const out: string[] = [];
  for (const block of decodeEntities(text).split(/\n{2,}/)) {
    const line = block.replace(/\s+/g, " ").trim();
    if (!line || line === HEADING_PREFIX.trim()) continue;
    if (/^(book now|reserve now)\b/i.test(line) || /\bbook now\b.*!$/i.test(line)) continue;
    out.push(line.length > 1200 ? `${line.slice(0, 1197).trimEnd()}…` : line);
  }
  // A heading with nothing after it says nothing.
  while (out.length && out[out.length - 1]!.startsWith(HEADING_PREFIX)) out.pop();
  return out.slice(0, 14);
}

/**
 * A description as the page shows it: headings and paragraphs. Besides the
 * "## " lines, a short line with no closing punctuation followed by more text
 * is one of Nuitee's section titles ("Luxurious Accommodation with Top-Notch
 * Amenities") that its HTML didn't mark as one: a heading too, never the
 * lead paragraph or a meta description.
 */
export function descriptionBlocks(paragraphs: readonly string[] | null | undefined): { heading: boolean; text: string }[] {
  const list = paragraphs ?? [];
  return list.map((p, i) => {
    if (p.startsWith(HEADING_PREFIX)) return { heading: true, text: p.slice(HEADING_PREFIX.length) };
    const titleLike = p.length <= 90 && !/[.!?…:;,]["”’)]?$/.test(p) && i < list.length - 1;
    return { heading: titleLike, text: p };
  });
}

const MAX_PHOTOS = 24;
const MAX_FACILITIES = 60;

/**
 * A time as "HH:MM" (24-hour), from "15:00" or "03:00 PM"; null for anything
 * else, so an unreadable value is left out rather than guessed.
 */
export function clockTime(v: unknown): string | null {
  const m = typeof v === "string" ? /^\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?\s*$/.exec(v) : null;
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const half = m[3]?.toLowerCase();
  if (half) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (half === "pm" ? 12 : 0);
  }
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** The details endpoint's description, photos (cover first) with their captions, facility names and check-in times. */
export function parseDetails(json: unknown): HotelDetails {
  const d = obj(obj(json)?.data) ?? {};
  const images = arr(d.hotelImages)
    .map(obj)
    .filter((i): i is Json => !!i)
    .map((i, index) => ({
      url: [i.urlHd, i.url].find(isShowablePhoto),
      caption: str(i.caption) ?? "",
      cover: i.defaultImage === true,
      order: num(i.order) ?? 0,
      index,
    }))
    .filter((i): i is { url: string; caption: string; cover: boolean; order: number; index: number } => !!i.url)
    .sort((a, b) => Number(b.cover) - Number(a.cover) || a.order - b.order || a.index - b.index);
  // One entry per photo: the first caption Nuitee gives it.
  const captions = new Map<string, string>();
  for (const i of images) if (!captions.get(i.url)) captions.set(i.url, i.caption);
  const photos = [...captions.keys()];
  if (photos.length === 0 && isShowablePhoto(d.thumbnail)) {
    photos.push(d.thumbnail);
    captions.set(d.thumbnail, "");
  }

  const facilityNames = [
    ...arr(d.hotelFacilities).map((f) => str(f)),
    ...arr(d.facilities).map((f) => str(obj(f)?.name)),
  ].filter((f): f is string => !!f);
  const facilities: string[] = [];
  const seen = new Set<string>();
  for (const f of facilityNames) {
    const key = normalise(f);
    if (!seen.has(key)) {
      seen.add(key);
      facilities.push(f);
    }
  }

  // policyAttributes ("15:00") first, then the older checkinCheckoutTimes ("03:00 PM").
  const policy = obj(d.policyAttributes);
  const times = obj(d.checkinCheckoutTimes);
  const kept = photos.slice(0, MAX_PHOTOS);
  return {
    description: descriptionParagraphs(str(d.hotelDescription)),
    photos: kept,
    photoCaptions: kept.map((url) => captions.get(url) ?? ""),
    facilities: facilities.slice(0, MAX_FACILITIES),
    checkinTime: clockTime(obj(policy?.checkIn)?.from) ?? clockTime(times?.checkin_start),
    checkoutTime: clockTime(obj(policy?.checkOut)?.until) ?? clockTime(times?.checkout),
  };
}

/** The facilities worth naming on a hotel page, in this order, when the hotel has them. */
const HIGHLIGHTS: [RegExp, string][] = [
  [/private beach|beachfront|beach/i, "Beach"],
  [/outdoor (swimming )?pool|swimming pool|pool/i, "Swimming pool"],
  [/\bspa\b|wellness/i, "Spa"],
  [/hammam|turkish/i, "Hammam"],
  [/thalasso/i, "Thalasso"],
  [/fitness/i, "Fitness centre"],
  [/restaurant/i, "Restaurant"],
  [/\bbar\b/i, "Bar"],
  [/room service/i, "Room service"],
  [/airport (shuttle|transfer)/i, "Airport shuttle"],
  [/free wi-?fi/i, "Free WiFi"],
  [/garden/i, "Garden"],
  [/terrace/i, "Terrace"],
  [/family rooms/i, "Family rooms"],
  [/kids'? club|children'?s club/i, "Kids' club"],
  [/golf/i, "Golf"],
  [/tennis/i, "Tennis"],
  [/parking/i, "Parking"],
];

export function facilityHighlights(facilities: string[], max = 9): string[] {
  const out: string[] = [];
  for (const [re, label] of HIGHLIGHTS) {
    if (out.length >= max) break;
    if (facilities.some((f) => re.test(f))) out.push(label);
  }
  return out;
}

/** A URL slug from the hotel's name: "Dar El Jeld Hotel and Spa" -> "dar-el-jeld-hotel-and-spa". */
export function slugify(name: string): string {
  return normalise(name).replace(/ /g, "-").slice(0, 80).replace(/-+$/, "") || "hotel";
}

/**
 * Slugs for hotels, unique against `taken` (slugs already used by other
 * hotels or by estates): a clash gets the town, then a number.
 */
export function assignSlugs(hotels: { liteapiId: string; name: string; city: string | null }[], taken: ReadonlySet<string>): Map<string, string> {
  const used = new Set(taken);
  const out = new Map<string, string>();
  for (const h of hotels) {
    const base = slugify(h.name);
    let slug = base;
    if (used.has(slug) && h.city) slug = `${base}-${slugify(h.city)}`;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    out.set(h.liteapiId, slug);
  }
  return out;
}
