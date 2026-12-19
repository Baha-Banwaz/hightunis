// Public reads of the stays (hotels, dars, villas from Nuitee) and the site's
// own estates, for the homepage, /listings and the stay pages. Anon key: RLS shows only hotels that are in
// the feed and not hidden, and only published estates.

import { cache } from "react";
import { supabase } from "@/lib/supabase";
import { logQueryError } from "@/lib/query-log";
import { DESTINATION_SEED } from "@/lib/planner/destinations-seed";
import { placeLine } from "@/lib/hotels/place";
import { isGovernorate } from "@/lib/hotels/governorates";
import { travellerPlace } from "@/lib/hotels/destination-names";
import type { StayKind } from "@/lib/hotels/content";
import type { Locale } from "@/lib/i18n/locales";
import { HOTEL_FR_COLUMNS, type HotelFrench } from "@/lib/i18n/overlay";
import { frenchColumnsMissing } from "@/lib/query-log";
import {
  KIND_LABELS_BY_LOCALE,
  RATING_LABELS,
  placeIn,
  ratingLine as ratingLineIn,
  stayBadge as stayBadgeIn,
  starsLabel as starsLabelIn,
} from "@/lib/hotels/labels";

const CARD_COLUMNS =
  "id, liteapi_id, slug, name, kind, city, governorate, destination_slug, stars, rating, review_count, photos, featured, featured_order";
const PAGE_COLUMNS_BEFORE_SEO = `${CARD_COLUMNS}, address, lat, lng, chain, description, facilities`;
/** Phase 12's columns (supabase-phase12-seo.sql). */
const PAGE_COLUMNS_BEFORE_GUIDE = `${PAGE_COLUMNS_BEFORE_SEO}, hotel_type_id, photo_captions, checkin_time, checkout_time, seo_title, seo_description`;
/** Phase 13's columns (supabase-phase13-stay-guides.sql). */
const PAGE_COLUMNS = `${PAGE_COLUMNS_BEFORE_GUIDE}, guide_best_for, guide_body, guide_good_to_know, guide_faqs`;
const ESTATE_COLUMNS = "id, name, slug, category, location, price, image_url, gallery";

/** How many photos a card fades through on hover. */
const CARD_PHOTOS = 5;

export type HotelRow = {
  id: string;
  liteapi_id: string;
  slug: string;
  name: string;
  kind: StayKind;
  city: string | null;
  /** Null until the first phase-11 sync has placed it. */
  governorate: string | null;
  destination_slug: string | null;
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
  // Phase 12: null until supabase-phase12-seo.sql has run and a sync has filled them.
  hotel_type_id?: number | null;
  photo_captions?: string[] | null;
  checkin_time?: string | null;
  checkout_time?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  // Phase 13: "The HighTunis guide"; null until supabase-phase13-stay-guides.sql has run and the stay has one.
  guide_best_for?: string | null;
  guide_body?: string | null;
  guide_good_to_know?: string[] | null;
  /** jsonb: [{ q, a }] */
  guide_faqs?: unknown;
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

/** One card on the homepage or /listings: a stay from Nuitee or one of our estates. */
export type CollectionItem = {
  key: string;
  slug: string;
  title: string;
  location: string;
  /** The black label on the photo. */
  badge: string;
  /** The /listings filters: governorate slug (null: only under "all"), and kind. */
  region: string | null;
  type: StayKind;
  images: string[];
} & (
  | {
      kind: "hotel";
      liteapiId: string;
      rating: number | null;
      reviewCount: number | null;
      /** A villa or home: no live price, booked through the concierge. */
      onRequest: boolean;
    }
  | { kind: "estate"; price: string }
);

export function destinationName(slug: string | null | undefined): string {
  if (!slug) return "";
  return DESTINATION_SEED.find((d) => d.slug === slug)?.name ?? slug;
}

/**
 * Where a stay is, as travellers say it (destination-names.ts): "Taguermess,
 * Djerba", "Hammamet, Nabeul", "Gammarth, Tunis". A row not yet placed in a
 * governorate takes its planner destination.
 */
export function stayPlace(h: Pick<HotelRow, "city" | "governorate" | "destination_slug">, locale: Locale = "en"): string {
  const place = isGovernorate(h.governorate)
    ? travellerPlace(h.city, h.governorate)
    : placeLine(h.city, destinationName(h.destination_slug));
  return placeIn(locale, place);
}

/** The label for a kind of stay, as the filters and badges say it (English; lib/hotels/labels.ts has both). */
export const KIND_LABELS: Record<StayKind, string> = KIND_LABELS_BY_LOCALE.en;

const toNum = (v: number | string | null): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
};

export function starsLabel(stars: number | string | null, locale: Locale = "en"): string {
  return starsLabelIn(stars, locale);
}

/** The label on a stay's photo: "5-Star Hotel", "Dar & Guest House", "Private Residence". */
export function stayBadge(h: Pick<HotelRow, "kind" | "stars">, locale: Locale = "en"): string {
  return stayBadgeIn(h, locale);
}

/**
 * What the guest rating is labelled with: Nuitee (LiteAPI) gives the score
 * and the number of reviews, not the site they come from. English; the
 * French is RATING_LABELS.fr.
 */
export const RATING_LABEL = RATING_LABELS.en;

/** "9.2 · 1,956 reviews", or null when Nuitee has no rating. */
export function ratingLine(rating: number | string | null, reviews: number | null, locale: Locale = "en"): string | null {
  return ratingLineIn(rating, reviews, locale);
}

function hotelItem(h: HotelRow, locale: Locale = "en"): CollectionItem {
  return {
    kind: "hotel",
    key: `hotel:${h.id}`,
    slug: h.slug,
    title: h.name,
    location: stayPlace(h, locale),
    badge: stayBadge(h, locale),
    region: h.governorate,
    type: h.kind,
    images: (h.photos ?? []).slice(0, CARD_PHOTOS),
    liteapiId: h.liteapi_id,
    rating: toNum(h.rating),
    reviewCount: h.review_count,
    onRequest: h.kind === "home",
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
    region: null,
    type: "home",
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

/** Everything on /listings: the stays, then our own published estates. */
export async function collectionItems(locale: Locale = "en"): Promise<CollectionItem[]> {
  const [hotels, estates] = await Promise.all([
    hotelsQuery(CARD_COLUMNS),
    supabase.from("properties").select(ESTATE_COLUMNS).eq("published", true).order("order", { ascending: true }),
  ]);
  logQueryError("hotels", hotels.error);
  logQueryError("properties", estates.error);
  return [
    ...((hotels.data ?? []) as unknown as HotelRow[]).map((h) => hotelItem(h, locale)),
    ...((estates.data ?? []) as EstateRow[]).map(estateItem),
  ];
}

/** A small card for a stay a guide recommends: its page, photos, name, place and score. */
export type StayCardItem = {
  slug: string;
  name: string;
  place: string;
  images: string[];
  rating: string | null;
};

/**
 * The shown stays among these slugs, for the cards under a guide's lists.
 * A slug that is hidden or gone is simply missing (its link stays in the text).
 */
export const stayCardsBySlug = cache(async (slugs: readonly string[], locale: Locale = "en"): Promise<Map<string, StayCardItem>> => {
  if (!slugs.length) return new Map();
  const { data, error } = await supabase.from("hotels").select(CARD_COLUMNS).in("slug", [...slugs]);
  logQueryError("hotels", error);
  return new Map(
    ((data ?? []) as unknown as HotelRow[]).map((h) => [
      h.slug,
      {
        slug: h.slug,
        name: h.name,
        place: stayPlace(h, locale),
        images: (h.photos ?? []).slice(0, 3),
        rating: ratingLine(h.rating, h.review_count, locale),
      },
    ]),
  );
});

/**
 * The homepage's cards: the hotels and estates the admin featured, hotels
 * first. Until anything is featured, the best-rated hotels, so the section
 * is never empty.
 */
export async function homepageItems(limit = 9, locale: Locale = "en"): Promise<CollectionItem[]> {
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
  const featured = hotelRows.filter((h) => h.featured).map((h) => hotelItem(h, locale));
  const ownEstates = ((estates.data ?? []) as EstateRow[]).map(estateItem);
  const picked = [...featured, ...ownEstates];
  return (picked.length > 0 ? picked : hotelRows.map((h) => hotelItem(h, locale))).slice(0, limit);
}

/**
 * One hotel's page, by slug; null when it isn't shown. Should the phase-13 or
 * phase-12 columns be missing (that SQL not run yet), the page is read
 * without them (no guide, generated SEO texts) rather than answering 404.
 */
export const getHotel = cache(async (slug: string): Promise<HotelPageRow | null> => {
  let { data, error } = await supabase.from("hotels").select(PAGE_COLUMNS).eq("slug", slug).maybeSingle();
  for (const columns of [PAGE_COLUMNS_BEFORE_GUIDE, PAGE_COLUMNS_BEFORE_SEO]) {
    if (error?.code !== "42703") break;
    ({ data, error } = await supabase.from("hotels").select(columns).eq("slug", slug).maybeSingle());
  }
  logQueryError("hotels", error);
  return (data as unknown as HotelPageRow | null) ?? null;
});

/**
 * A stay's French text (supabase-phase15-french.sql), for its /fr page; null
 * until that SQL has run, so the French page shows the English text. Read
 * apart from getHotel so the English page's query is exactly as before.
 */
export const getHotelFrench = cache(async (slug: string): Promise<HotelFrench | null> => {
  const { data, error } = await supabase.from("hotels").select(HOTEL_FR_COLUMNS).eq("slug", slug).maybeSingle();
  if (frenchColumnsMissing(error)) return null;
  logQueryError("hotels (French)", error);
  return (data as HotelFrench | null) ?? null;
});

/** Slugs of every shown hotel, for static params and the sitemap. */
export async function hotelSlugs(): Promise<{ slug: string; name: string }[]> {
  const { data, error } = await supabase.from("hotels").select("slug, name");
  logQueryError("hotels", error);
  return (data ?? []) as { slug: string; name: string }[];
}
