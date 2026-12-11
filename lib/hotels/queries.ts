// Public reads of the hotels and the site's own estates, for the homepage,
// /listings and the hotel pages. Anon key: RLS shows only hotels that are in
// the feed and not hidden, and only published estates.

import { cache } from "react";
import { supabase } from "@/lib/supabase";
import { logQueryError } from "@/lib/query-log";
import { DESTINATION_SEED } from "@/lib/planner/destinations-seed";

const CARD_COLUMNS =
  "id, liteapi_id, slug, name, city, destination_slug, stars, rating, review_count, photos, featured, featured_order";
const PAGE_COLUMNS = `${CARD_COLUMNS}, address, lat, lng, chain, description, facilities`;
const ESTATE_COLUMNS = "id, name, slug, category, location, price, image_url, gallery";

/** How many photos a card fades through on hover. */
const CARD_PHOTOS = 5;

export type HotelRow = {
  id: string;
  liteapi_id: string;
  slug: string;
  name: string;
  city: string | null;
  destination_slug: string;
  stars: number | string | null;
  rating: number | string | null;
  review_count: number | null;
  photos: string[] | null;
  featured: boolean;
  featured_order: number | null;
};

export type HotelPageRow = HotelRow & {
  address: string | null;
  lat: number | string | null;
  lng: number | string | null;
  chain: string | null;
  description: string[] | null;
  facilities: string[] | null;
};

type EstateRow = {
  id: string;
  name: string;
  slug: string;
  category: string;
  location: string;
  price: string;
  image_url: string;
  gallery: string[] | null;
};

/** One card on the homepage or /listings: a Nuitee hotel or one of our estates. */
export type CollectionItem = {
  key: string;
  slug: string;
  title: string;
  location: string;
  /** The black label on the photo. */
  badge: string;
  /** Which /listings tab the card is under. */
  tab: string;
  images: string[];
} & (
  | { kind: "hotel"; liteapiId: string; rating: number | null; reviewCount: number | null }
  | { kind: "estate"; price: string }
);

export function destinationName(slug: string): string {
  return DESTINATION_SEED.find((d) => d.slug === slug)?.name ?? slug;
}

const toNum = (v: number | string | null): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
};

export function starsLabel(stars: number | string | null): string {
  const n = toNum(stars);
  return n ? `${Number.isInteger(n) ? n : n.toFixed(1)}-Star Hotel` : "Hotel";
}

/** "9.2 · 1,956 reviews", or null when Nuitee has no rating. */
export function ratingLine(rating: number | string | null, reviews: number | null): string | null {
  const r = toNum(rating);
  if (!r) return null;
  const count = reviews && reviews > 0 ? ` · ${reviews.toLocaleString("en-GB")} reviews` : "";
  return `${r.toFixed(1)}${count}`;
}

function hotelItem(h: HotelRow): CollectionItem {
  const destination = destinationName(h.destination_slug);
  return {
    kind: "hotel",
    key: `hotel:${h.id}`,
    slug: h.slug,
    title: h.name,
    location: h.city && !destination.includes(h.city) ? `${h.city}, ${destination}` : destination,
    badge: starsLabel(h.stars),
    tab: destination,
    images: (h.photos ?? []).slice(0, CARD_PHOTOS),
    liteapiId: h.liteapi_id,
    rating: toNum(h.rating),
    reviewCount: h.review_count,
  };
}

function estateItem(p: EstateRow): CollectionItem {
  return {
    kind: "estate",
    key: `estate:${p.id}`,
    slug: p.slug,
    title: p.name,
    location: p.location,
    badge: p.category,
    tab: p.category,
    images: Array.from(new Set([p.image_url, ...(p.gallery ?? [])].filter((s): s is string => Boolean(s)))),
    price: p.price,
  };
}

/** Featured first (in the admin's order), then the best rated. */
function hotelsQuery(columns: string) {
  return supabase
    .from("hotels")
    .select(columns)
    .order("featured", { ascending: false })
    .order("featured_order", { ascending: true, nullsFirst: false })
    .order("rating", { ascending: false, nullsFirst: false })
    .order("review_count", { ascending: false, nullsFirst: false });
}

/** Everything on /listings: the hotels, then our own published estates. */
export async function collectionItems(): Promise<CollectionItem[]> {
  const [hotels, estates] = await Promise.all([
    hotelsQuery(CARD_COLUMNS),
    supabase.from("properties").select(ESTATE_COLUMNS).eq("published", true).order("order", { ascending: true }),
  ]);
  logQueryError("hotels", hotels.error);
  logQueryError("properties", estates.error);
  return [
    ...((hotels.data ?? []) as unknown as HotelRow[]).map(hotelItem),
    ...((estates.data ?? []) as EstateRow[]).map(estateItem),
  ];
}

/**
 * The homepage's cards: the hotels and estates the admin featured, hotels
 * first. Until anything is featured, the best-rated hotels, so the section
 * is never empty.
 */
export async function homepageItems(limit = 9): Promise<CollectionItem[]> {
  const [hotels, estates] = await Promise.all([
    hotelsQuery(CARD_COLUMNS).limit(limit),
    supabase
      .from("properties")
      .select(ESTATE_COLUMNS)
      .eq("published", true)
      .eq("featured", true)
      .order("order", { ascending: true })
      .limit(limit),
  ]);
  logQueryError("hotels", hotels.error);
  logQueryError("properties", estates.error);
  const hotelRows = (hotels.data ?? []) as unknown as HotelRow[];
  const featured = hotelRows.filter((h) => h.featured).map(hotelItem);
  const ownEstates = ((estates.data ?? []) as EstateRow[]).map(estateItem);
  const picked = [...featured, ...ownEstates];
  return (picked.length > 0 ? picked : hotelRows.map(hotelItem)).slice(0, limit);
}

/** One hotel's page, by slug; null when it isn't shown. */
export const getHotel = cache(async (slug: string): Promise<HotelPageRow | null> => {
  const { data, error } = await supabase.from("hotels").select(PAGE_COLUMNS).eq("slug", slug).maybeSingle();
  logQueryError("hotels", error);
  return (data as unknown as HotelPageRow | null) ?? null;
});

/** Slugs of every shown hotel, for static params and the sitemap. */
export async function hotelSlugs(): Promise<{ slug: string; name: string }[]> {
  const { data, error } = await supabase.from("hotels").select("slug, name");
  logQueryError("hotels", error);
  return (data ?? []) as { slug: string; name: string }[];
}
