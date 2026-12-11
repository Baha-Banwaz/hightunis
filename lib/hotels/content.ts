// Hotel content from Nuitee (LiteAPI): which hotels the site shows, and what
// it shows about them. Pure functions over the API's JSON, so they are tested
// without the network (content.test.ts); the calls live in liteapi-content.ts.
//
// The list is automatic: every hotel in one of our destinations with 4.5 or
// 5 stars, a guest rating of 8.5 or more, and at least 50 reviews. Nuitee
// filters stars and rating itself; reviews, deleted hotels and duplicates are
// filtered here.

import type { Destination } from "../planner/types.ts";
import { haversineMeters } from "../planner/geo.ts";

export const FEED_FILTER = { starRating: "4.5,5.0", minRating: 8.5, minReviews: 50 } as const;

/** One hotel as the list endpoint (/data/hotels) describes it. */
export type FeedHotel = {
  liteapiId: string;
  name: string;
  city: string | null;
  destinationSlug: string;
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
  facilities: string[];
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
    else if ((h.reviewCount ?? 0) > (out[i]!.reviewCount ?? 0)) out[i] = { ...h, destinationSlug: out[i]!.destinationSlug };
  }
  return out;
}

/**
 * The /data/hotels response for one destination, as the hotels the site
 * shows: deleted hotels, hotels under the rating or review count, and
 * duplicates are dropped.
 */
export function parseFeed(json: unknown, destination: Pick<Destination, "slug">): FeedHotel[] {
  const hotels: FeedHotel[] = [];
  for (const entry of arr(obj(json)?.data)) {
    const h = obj(entry);
    const liteapiId = str(h?.id);
    const name = str(h?.name);
    if (!h || !liteapiId || !name || h.deletedAt) continue;
    const reviewCount = num(h.reviewCount);
    if ((reviewCount ?? 0) < FEED_FILTER.minReviews) continue;
    const rating = positive(num(h.rating));
    if (rating === null || rating < FEED_FILTER.minRating) continue;
    hotels.push({
      liteapiId,
      name,
      city: str(h.city),
      destinationSlug: destination.slug,
      stars: positive(num(h.stars, h.starRating)),
      rating,
      reviewCount,
      address: str(h.address),
      lat: num(h.latitude, obj(h.location)?.latitude),
      lng: num(h.longitude, obj(h.location)?.longitude),
      chain: str(h.chain) === "Not Available" ? null : str(h.chain),
      photo: [h.main_photo, h.thumbnail].find(isShowablePhoto) ?? null,
      descriptionHtml: str(h.hotelDescription),
    });
  }
  return dedupe(hotels);
}

/** Feeds of several destinations as one list: a hotel inside two radii counts once, under the first. */
export function mergeFeeds(feeds: FeedHotel[][]): FeedHotel[] {
  const seen = new Set<string>();
  const all: FeedHotel[] = [];
  for (const feed of feeds) for (const h of feed) if (!seen.has(h.liteapiId)) { seen.add(h.liteapiId); all.push(h); }
  return dedupe(all);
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

const MAX_PHOTOS = 24;
const MAX_FACILITIES = 60;

/** The details endpoint's description, photos (cover first) and facility names. */
export function parseDetails(json: unknown): HotelDetails {
  const d = obj(obj(json)?.data) ?? {};
  const images = arr(d.hotelImages)
    .map(obj)
    .filter((i): i is Json => !!i)
    .map((i, index) => ({ url: [i.urlHd, i.url].find(isShowablePhoto), cover: i.defaultImage === true, order: num(i.order) ?? 0, index }))
    .filter((i): i is { url: string; cover: boolean; order: number; index: number } => !!i.url)
    .sort((a, b) => Number(b.cover) - Number(a.cover) || a.order - b.order || a.index - b.index);
  const photos = [...new Set(images.map((i) => i.url))];
  if (photos.length === 0 && isShowablePhoto(d.thumbnail)) photos.push(d.thumbnail);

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

  return {
    description: descriptionParagraphs(str(d.hotelDescription)),
    photos: photos.slice(0, MAX_PHOTOS),
    facilities: facilities.slice(0, MAX_FACILITIES),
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
