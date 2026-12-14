import { ReactNode, cache } from "react";
import type { Metadata } from "next";
import { Wifi, Car, Plane, Wine, Anchor, Coffee } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { OG_DEFAULTS, TWITTER_DEFAULTS } from "@/lib/og";
import Link from "next/link";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema, estateSchema } from "@/lib/structured-data";
import { logQueryError } from "@/lib/query-log";
import { notFound } from "next/navigation";
import BookingForm from "./BookingForm";
import PropertyGallery from "./PropertyGallery";
import { brandSafe } from "@/app/components/Brand";
import { getHotel, hotelSlugs } from "@/lib/hotels/queries";
import { estateDescription, estateTitle, photoAlts, stayDescription, stayTitle } from "@/lib/hotels/seo";
import HotelDetail from "./HotelDetail";

export const revalidate = 3600;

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
  return data as unknown as {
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
  } | null;
});

// Our own estates and the Nuitee hotels share /listings/{slug}; the hotel
// sync never gives a hotel a slug an estate already uses.
export async function generateStaticParams() {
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
function pageMetadata(path: string, title: string, description: string, image?: { url: string; alt: string }): Metadata {
  const images = image ? [image] : OG_DEFAULTS.images;
  return {
    title: { absolute: title },
    description,
    // Spread the defaults back in: Next replaces the whole openGraph object,
    // so without this the page loses siteName and type.
    openGraph: { ...OG_DEFAULTS, url: path, title, description, images },
    twitter: { ...TWITTER_DEFAULTS, title, description, images },
  };
}

function estateImages(p: { image_url: string | null; gallery: unknown }): string[] {
  const gallery = Array.isArray(p.gallery) ? p.gallery.filter((g): g is string => typeof g === "string") : [];
  return Array.from(new Set([p.image_url, ...gallery].filter((s): s is string => Boolean(s))));
}

const estateAlts = (p: { name: string; location: string | null }, count: number) =>
  Array.from({ length: count }, (_, i) => (p.location ? `${p.name}, ${p.location}: photo ${i + 1}` : `${p.name}: photo ${i + 1}`));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const hotel = await getHotel(id);
  if (hotel) {
    const photo = hotel.photos?.[0];
    return pageMetadata(
      `/listings/${hotel.slug}`,
      stayTitle(hotel),
      stayDescription(hotel),
      photo ? { url: photo, alt: photoAlts(hotel)[0]! } : undefined,
    );
  }

  const property = await getProperty(id);
  if (!property) return { title: "Not Found" };

  const images = estateImages(property);
  return pageMetadata(
    `/listings/${property.slug}`,
    estateTitle(property),
    estateDescription(property),
    images[0] ? { url: images[0], alt: estateAlts(property, 1)[0]! } : undefined,
  );
}

export default async function ListingDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const hotel = await getHotel(id);
  if (hotel) return <HotelDetail hotel={hotel} />;

  const property = await getProperty(id);

  if (!property) {
    notFound();
  }

  const amenities = Array.isArray(property.amenities) ? property.amenities : [];
  const galleryImages = estateImages(property);

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd
          data={breadcrumbSchema([
            { name: "Home", href: "/" },
            { name: "The Collection", href: "/listings" },
            { name: property.name, href: `/listings/${property.slug}` },
          ])}
        />
        <JsonLd
          data={estateSchema({
            name: property.name,
            slug: property.slug,
            location: property.location,
            description: estateDescription(property),
            images: galleryImages,
          })}
        />
        <Breadcrumbs
          trail={[
            { name: "Home", href: "/" },
            { name: "The Collection", href: "/listings" },
            { name: property.name, href: `/listings/${property.slug}` },
          ]}
        />

        {/* Hero Title */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-16 border-b-2 border-black pb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-[3px] text-black/60 mb-4 block">
              {property.location}
            </span>
            <h1 className="text-6xl md:text-9xl font-black uppercase tracking-tighter leading-none">
              {property.name}
            </h1>
          </div>
          <div className="text-2xl md:text-4xl font-bold uppercase tracking-tight mt-8 md:mt-0">
            {property.price}
          </div>
        </div>

        {/* Catalog Gallery — drag or use the arrows */}
        <PropertyGallery images={galleryImages} name={property.name} alts={estateAlts(property, galleryImages.length)} />

        {/* Content & Booking Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-24 relative">

          {/* Main Content */}
          <div className="lg:col-span-8">
            <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8 border-b border-black/20 pb-4">
              The Architecture
            </h2>
            <p className="text-2xl md:text-4xl font-medium leading-[1.3] tracking-tight mb-24">
              {brandSafe(property.description ?? "")}
            </p>

            <p className="text-base font-medium leading-[1.7] text-black/60 mb-24 max-w-2xl">
              Every stay in{" "}
              <Link href="/listings" className="text-black border-b border-black hover:opacity-50 transition-opacity">
                the collection
              </Link>{" "}
              is arranged through our concierge. If you represent a property and want it
              presented this way, that is what the{" "}
              <Link href="/services" className="text-black border-b border-black hover:opacity-50 transition-opacity">
                agency division
              </Link>{" "}
              does.
            </p>

            <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8 border-b border-black/20 pb-4">
              Amenities
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-y-12">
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
