import Link from "next/link";
import { Check, Clock, MapPin, Star } from "lucide-react";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema, staySchema } from "@/lib/structured-data";
import { brandSafe } from "@/app/components/Brand";
import { descriptionBlocks, facilityHighlights } from "@/lib/hotels/content";
import { photoAlts } from "@/lib/hotels/seo";
import { RATING_LABEL, ratingLine, stayBadge, stayPlace, type HotelPageRow } from "@/lib/hotels/queries";
import PropertyGallery from "./PropertyGallery";
import HotelBooking from "./HotelBooking";

// A stay's page (hotel, dar or villa from Nuitee). The text and photos come
// from the daily sync; the prices and the Book link are fetched live by
// HotelBooking. Villas and homes are on request: the concierge books them.

export default function HotelDetail({ hotel }: { hotel: HotelPageRow }) {
  const onRequest = hotel.kind === "home";
  const trail = [
    { name: "Home", href: "/" },
    { name: "The Collection", href: "/listings" },
    { name: hotel.name, href: `/listings/${hotel.slug}` },
  ];
  const photos = hotel.photos ?? [];
  // Nuitee's section titles show as headings, even those its HTML didn't mark.
  const blocks = descriptionBlocks(hotel.description);
  // The first real paragraph is set large, as the estates' intro is.
  const lead = blocks.findIndex((b) => !b.heading);
  const facilities = hotel.facilities ?? [];
  const highlights = facilityHighlights(facilities, 9);
  const rating = ratingLine(hotel.rating, hotel.review_count);
  const place = stayPlace(hotel);
  const noun = hotel.kind === "hotel" ? "hotel" : hotel.kind === "dar" ? "house" : "residence";
  // From Nuitee, as in the page's JSON-LD; shown only when known.
  const times = [
    hotel.checkin_time ? `Check-in from ${hotel.checkin_time}` : "",
    hotel.checkout_time ? `check-out until ${hotel.checkout_time}` : "",
  ]
    .filter(Boolean)
    .join(", ")
    .replace(/^check-out/, "Check-out");

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd data={breadcrumbSchema(trail)} />
        <JsonLd data={staySchema(hotel)} />
        <Breadcrumbs trail={trail} />

        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-8 mb-16 border-b-2 border-black pb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-[3px] text-black/60 mb-4 block">{place}</span>
            <h1 className="text-5xl md:text-8xl font-black uppercase tracking-tighter leading-[0.95] break-words">
              {hotel.name}
            </h1>
          </div>
          <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
            <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[3px]">
              {hotel.kind === "hotel" && <Star size={14} aria-hidden className="fill-black" />}
              {stayBadge(hotel)}
            </span>
            {rating && (
              // Nuitee gives the score and the count, not the site the reviews come from.
              <span className="flex flex-col items-start md:items-end gap-1">
                <span className="text-2xl md:text-3xl font-bold tracking-tight">
                  <span className="sr-only">{RATING_LABEL}: </span>
                  {rating}
                </span>
                <span aria-hidden className="text-[10px] font-bold uppercase tracking-[2px] text-black/60">
                  {RATING_LABEL}
                </span>
              </span>
            )}
          </div>
        </div>

        {photos.length > 0 && <PropertyGallery images={photos} name={hotel.name} alts={photoAlts(hotel)} />}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 lg:gap-24 relative">
          <div className="lg:col-span-8">
            <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8 border-b border-black/20 pb-4">
              {`About the ${noun}`}
            </h2>
            <div className="flex flex-col gap-6 mb-20 max-w-3xl">
              {blocks.map(({ heading, text: para }, i) =>
                heading ? (
                  <h3 key={i} className="text-sm font-black uppercase tracking-[2px] mt-6">
                    {brandSafe(para)}
                  </h3>
                ) : (
                  <p
                    key={i}
                    className={
                      i === lead
                        ? "text-xl md:text-2xl font-medium leading-[1.4] tracking-tight"
                        : "text-base font-medium leading-[1.75] text-black/75"
                    }
                  >
                    {brandSafe(para)}
                  </p>
                ),
              )}
            </div>

            {highlights.length > 0 && (
              <>
                <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8 border-b border-black/20 pb-4">
                  Highlights
                </h2>
                <ul className="grid grid-cols-2 lg:grid-cols-3 gap-y-8 gap-x-6 mb-12">
                  {highlights.map((label) => (
                    <li key={label} className="flex items-center gap-3">
                      <Check size={18} aria-hidden />
                      <span className="text-sm font-bold uppercase tracking-widest">{label}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {facilities.length > 0 && (
              <details className="group mb-20 border-b border-black/20 pb-4">
                <summary className="cursor-pointer list-none text-[10px] font-bold uppercase tracking-[3px] text-black/60 hover:text-black">
                  {`All facilities (${facilities.length})`}
                </summary>
                <ul className="mt-6 columns-1 sm:columns-2 lg:columns-3 gap-6 text-sm font-medium text-black/75">
                  {facilities.map((f) => (
                    <li key={f} className="mb-2 break-inside-avoid">
                      {f}
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {hotel.address && (
              <p className={`flex items-start gap-3 text-sm font-medium text-black/75 ${times ? "mb-4" : "mb-12"}`}>
                <MapPin size={18} aria-hidden className="shrink-0 mt-0.5" />
                <span>{hotel.address}</span>
              </p>
            )}
            {times && (
              <p className="flex items-start gap-3 text-sm font-medium text-black/75 mb-12">
                <Clock size={18} aria-hidden className="shrink-0 mt-0.5" />
                <span>{times}</span>
              </p>
            )}

            <p className="text-base font-medium leading-[1.7] text-black/60 max-w-2xl">
              {onRequest
                ? "Private residences are arranged by our concierge: we confirm availability and the rate for your dates, and arrange transfers if you need them. More in "
                : "Prices are live from our booking partner and change with availability. Book online in a few steps, or ask our concierge to arrange the stay, transfers included. More in "}
              <Link href="/listings" className="text-black border-b border-black hover:opacity-50 transition-opacity">
                the collection
              </Link>
              .
            </p>
          </div>

          <div className="lg:col-span-4">
            <HotelBooking hotelId={hotel.id} liteapiId={hotel.liteapi_id} hotelName={hotel.name} onRequest={onRequest} />
          </div>
        </div>
      </div>
    </div>
  );
}
