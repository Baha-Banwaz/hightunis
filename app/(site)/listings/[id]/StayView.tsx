import { ReactNode, cache } from "react";
import type { Metadata } from "next";
import { Wifi, Car, Plane, Wine, Anchor, Coffee } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { OG_DEFAULTS, TWITTER_DEFAULTS } from "@/lib/og";
import Link from "next/link";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema, estateSchema, webPageSchema } from "@/lib/structured-data";
import { frenchColumnsMissing, logQueryError } from "@/lib/query-log";
import { notFound } from "next/navigation";
import BookingForm from "./BookingForm";
import PropertyGallery from "./PropertyGallery";
import { brandSafe } from "@/app/components/Brand";
import { getHotel, getHotelFrench, hotelSlugs, type HotelPageRow } from "@/lib/hotels/queries";
import { estateDescription, estateTitle, photoAlts, stayDescription, stayTitle } from "@/lib/hotels/seo";
import { estateTitleFr, photoAltsFr, stayDescriptionFr, stayTitleFr } from "@/lib/hotels/seo-fr";
import { frenchPlace } from "@/lib/hotels/labels";
import { frenchEstate, frenchStay } from "@/lib/i18n/overlay";
import type { Locale } from "@/lib/i18n/locales";
import { localeAlternates, ogDefaults, pathIn } from "@/lib/i18n/metadata";
import { NOT_FOUND_TEXT, SITE_TEXT } from "@/lib/i18n/text/shell";
import { GALLERY_TEXT, STAY_TEXT } from "@/lib/i18n/text/stay";
import { SITE_URL } from "@/lib/site-config";
import HotelDetail from "./HotelDetail";

// A stay's page or one of our own estates' pages, in either language:
// app/(site)/listings/[id]/page.tsx and app/fr/listings/[id]/page.tsx render
// it. Both share /listings/{slug}: the hotel sync never gives a hotel a slug an
// estate already uses, and the French page keeps the same slug.

const ICON_MAP: Record<string, ReactNode> = {
  "Infinity Pool": <Anchor size={20} />,
  "Private Chef": <Wine size={20} />,
  "Airport Transfer": <Plane size={20} />,
  "Chauffeur": <Car size={20} />,
  "High-Speed WiFi": <Wifi size={20} />,
  "Daily Breakfast": <Coffee size={20} />,
  "Spa & Hammam": <Wine size={20} />,
  "3 En-suite Cabins": <Anchor size={20} />,
  "Private Cinema": <Wine size={20} />,
};

const ESTATE_COLUMNS = "id, name, slug, category, location, price, description, image_url, gallery, amenities";

type Estate = {
  id: string;
  name: string;
  slug: string;
  category: string;
  location: string;
  price: string;
  description: string | null;
  image_url: string | null;
  gallery: unknown;
  amenities: unknown;
  seo_title?: string | null;
  seo_description?: string | null;
};

// cache() dedupes the query between generateMetadata and the page render
const getProperty = cache(async (slug: string) => {
  const read = (columns: string) =>
    supabase
      .from("properties")
      .select(columns)
      .eq("slug", slug)
      // Defence in depth: RLS already hides unpublished rows from the anon key,
      // but do not rely on a single layer for that.
      .eq("published", true)
      .single();
  // The SEO columns come with supabase-phase12-seo.sql; until then, without them.
  let { data, error } = await read(`${ESTATE_COLUMNS}, seo_title, seo_description`);
  if (error?.code === "42703") ({ data, error } = await read(ESTATE_COLUMNS));
  logQueryError("properties", error);
  return data as unknown as Estate | null;
});

/** An estate's French text (supabase-phase15-french.sql); null until that SQL has run. */
const getPropertyFrench = cache(async (slug: string) => {
  const { data, error } = await supabase
    .from("properties")
    .select("description_fr, seo_title_fr, seo_description_fr")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (frenchColumnsMissing(error)) return null;
  logQueryError("properties (French)", error);
  return (data as { description_fr: string | null; seo_title_fr: string | null; seo_description_fr: string | null } | null) ?? null;
});

/** Every stay's and estate's slug, for both languages' static params. */
export async function stayStaticParams() {
  const [{ data, error }, hotels] = await Promise.all([
    supabase.from("properties").select("slug").eq("published", true),
    hotelSlugs(),
  ]);
  logQueryError("properties", error);
  return [...hotels.map(({ slug }) => ({ id: slug })), ...(data ?? []).map(({ slug }) => ({ id: slug }))];
}

/**
 * The page's title, description and social previews: the stay's first photo
 * with its alt text, else the site's share image. The title is complete
 * (brand included), so the layout's "| HighTunis" template is bypassed.
 */
function pageMetadata(
  locale: Locale,
  enPath: string,
  title: string,
  description: string,
  image?: { url: string; alt: string },
): Metadata {
  // Spread the defaults back in: Next replaces the whole openGraph object,
  // so without this the page loses siteName and type.
  const defaults = locale === "en" ? OG_DEFAULTS : ogDefaults(locale);
  const images = image ? [image] : defaults.images;
  return {
    title: { absolute: title },
    description,
    alternates: localeAlternates(locale, enPath),
    openGraph: { ...defaults, url: pathIn(locale, enPath), title, description, images },
    twitter: { ...TWITTER_DEFAULTS, title, description, images },
  };
}

function estateImages(p: { image_url: string | null; gallery: unknown }): string[] {
  const gallery = Array.isArray(p.gallery) ? p.gallery.filter((g): g is string => typeof g === "string") : [];
  return Array.from(new Set([p.image_url, ...gallery].filter((s): s is string => Boolean(s))));
}

const estateAlts = (locale: Locale, p: { name: string; location: string | null }, count: number) =>
  Array.from({ length: count }, (_, i) =>
    p.location ? GALLERY_TEXT[locale].photo(`${p.name}, ${locale === "fr" ? frenchPlace(p.location) : p.location}`, i + 1) : GALLERY_TEXT[locale].photo(p.name, i + 1),
  );

/** The English row with the French SEO overrides, for the French SEO texts. */
async function frenchSeoStay(hotel: HotelPageRow) {
  const fr = await getHotelFrench(hotel.slug);
  const { row, english } = frenchStay(hotel, fr);
  return { seo: { ...hotel, seo_title: row.seo_title ?? null, seo_description: row.seo_description ?? null }, row, english };
}

/** The estate in the page's language: the French description and SEO overrides on /fr. */
async function estateIn(locale: Locale, property: Estate) {
  if (locale === "en") return { estate: property, english: false };
  const { estate, english } = frenchEstate({ ...property, description: property.description ?? "" }, await getPropertyFrench(property.slug));
  return { estate: { ...estate, description: estate.description || null }, english };
}

export async function stayMetadata(id: string, locale: Locale): Promise<Metadata> {
  const hotel = await getHotel(id);
  if (hotel) {
    const photo = hotel.photos?.[0];
    const enPath = `/listings/${hotel.slug}`;
    if (locale === "en") {
      return pageMetadata(locale, enPath, stayTitle(hotel), stayDescription(hotel), photo ? { url: photo, alt: photoAlts(hotel)[0]! } : undefined);
    }
    const { seo } = await frenchSeoStay(hotel);
    return pageMetadata(locale, enPath, stayTitleFr(seo), stayDescriptionFr(seo), photo ? { url: photo, alt: photoAltsFr(seo)[0]! } : undefined);
  }

  const found = await getProperty(id);
  if (!found) return { title: locale === "en" ? "Not Found" : NOT_FOUND_TEXT.fr.title };
  const { estate: property } = await estateIn(locale, found);

  const images = estateImages(property);
  return pageMetadata(
    locale,
    `/listings/${property.slug}`,
    locale === "en" ? estateTitle(property) : estateTitleFr(property),
    estateDescription(property),
    images[0] ? { url: images[0], alt: estateAlts(locale, property, 1)[0]! } : undefined,
  );
}

export default async function StayView({ id, locale }: { id: string; locale: Locale }) {
  const hotel = await getHotel(id);
  if (hotel) {
    if (locale === "en") return <HotelDetail hotel={hotel} />;
    const { row, english } = await frenchSeoStay(hotel);
    return <HotelDetail hotel={hotel} locale={locale} french={{ row, english }} />;
  }

  const found = await getProperty(id);

  if (!found) {
    notFound();
  }

  const { estate: property, english } = await estateIn(locale, found);
  const text = STAY_TEXT[locale];
  const amenities = Array.isArray(property.amenities) ? property.amenities : [];
  const galleryImages = estateImages(property);
  const path = pathIn(locale, `/listings/${property.slug}`);
  const trail = [
    { name: SITE_TEXT[locale].home, href: pathIn(locale, "/") },
    { name: text.collection, href: pathIn(locale, "/listings") },
    { name: property.name, href: path },
  ];
  const location = locale === "fr" ? frenchPlace(property.location ?? "") : property.location;
  const [noteBefore, noteCollection, noteMiddle, noteAgency, noteAfter] = text.estateNote;

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd data={breadcrumbSchema(trail)} />
        <JsonLd
          data={{
            ...estateSchema({
              name: property.name,
              slug: property.slug,
              location,
              description: estateDescription(property),
              images: galleryImages,
            }),
            // The French page's own address.
            ...(locale === "fr" ? { url: `${SITE_URL}${path}` } : {}),
          }}
        />
        {locale === "fr" && (
          <JsonLd
            data={webPageSchema({
              path,
              englishPath: `/listings/${property.slug}`,
              name: estateTitleFr(property),
              description: estateDescription(property),
            })}
          />
        )}
        <Breadcrumbs trail={trail} label={SITE_TEXT[locale].breadcrumb} />

        {/* Hero Title */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-16 border-b-2 border-black pb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-[3px] text-black/60 mb-4 block">
              {location}
            </span>
            <h1 className="text-title-xl font-black uppercase tracking-tighter leading-none wrap-anywhere">
              {property.name}
            </h1>
          </div>
          <div className="text-2xl md:text-4xl font-bold uppercase tracking-tight mt-8 md:mt-0">
            {property.price}
          </div>
        </div>

        {/* Catalog Gallery — drag or use the arrows */}
        <PropertyGallery images={galleryImages} name={property.name} alts={estateAlts(locale, property, galleryImages.length)} />

        {/* Content & Booking Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-24 lg:gap-12 xl:gap-24 relative">

          {/* Main Content */}
          <div className="lg:col-span-8">
            <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8 border-b border-black/20 pb-4">
              {text.architecture}
            </h2>
            <p className="text-2xl md:text-4xl font-medium leading-[1.3] tracking-tight mb-24" {...(english ? { lang: "en" } : {})}>
              {brandSafe(property.description ?? "")}
            </p>

            <p className="text-base font-medium leading-[1.7] text-black/60 mb-24 max-w-2xl">
              {noteBefore}{" "}
              <Link href={pathIn(locale, "/listings")} className="text-black border-b border-black hover:opacity-50 transition-opacity">
                {noteCollection}
              </Link>{" "}
              {noteMiddle}{" "}
              <Link href={pathIn(locale, "/services")} className="text-black border-b border-black hover:opacity-50 transition-opacity">
                {noteAgency}
              </Link>
              {noteAfter}
            </p>

            <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8 border-b border-black/20 pb-4">
              {text.amenities}
            </h2>
            {/* The admin's own words, in English. */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-y-12" {...(locale === "fr" ? { lang: "en" } : {})}>
              {amenities.map((amenity: string, idx: number) => (
                <div key={idx} className="flex items-center gap-4">
                  <div className="text-black">{ICON_MAP[amenity] || <Wifi size={20} />}</div>
                  <span className="text-sm font-bold uppercase tracking-widest">{amenity}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Sticky Booking Widget */}
          <div className="lg:col-span-4">
            <BookingForm propertyId={property.id} propertyName={property.name} />
          </div>

        </div>
      </div>
    </div>
  );
}
