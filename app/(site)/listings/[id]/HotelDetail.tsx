import Link from "next/link";
import { Check, Clock, MapPin, Star } from "lucide-react";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema, staySchema, webPageSchema } from "@/lib/structured-data";
import { brandSafe } from "@/app/components/Brand";
import { descriptionBlocks, facilityHighlights } from "@/lib/hotels/content";
import { photoAlts } from "@/lib/hotels/seo";
import { photoAltsFr, stayDescriptionFr, stayJsonLdFr, stayTitleFr } from "@/lib/hotels/seo-fr";
import { guideBlocks, guideFaqJsonLd, guideSpans, stayGuide, type GuideSpan } from "@/lib/hotels/stay-guides";
import { RATING_LABELS } from "@/lib/hotels/labels";
import { ratingLine, stayBadge, stayPlace, type HotelPageRow } from "@/lib/hotels/queries";
import { GUIDE_PLACES, guideForStay } from "@/lib/guides/region-guides";
import { localePath, type Locale } from "@/lib/i18n/locales";
import { pathIn } from "@/lib/i18n/metadata";
import type { StillEnglish } from "@/lib/i18n/overlay";
import { SITE_TEXT } from "@/lib/i18n/text/shell";
import { FILTER_TEXT, HIGHLIGHTS_FR, STAY_TEXT } from "@/lib/i18n/text/stay";
import { SITE_URL } from "@/lib/site-config";
import PropertyGallery from "./PropertyGallery";
import HotelBooking from "./HotelBooking";

// A stay's page (hotel, dar or villa from Nuitee), in either language. The
// text and photos come from the daily sync; the prices and the Book link are
// fetched live by HotelBooking. Villas and homes are on request: the concierge
// books them. A stay with our own write-up shows "The HighTunis guide" in
// place of the partner's description.
//
// On /fr the French text (lib/i18n/overlay.ts) is shown where it exists. A
// part still in English (not translated yet) is marked lang="en", and the
// guide's FAQPage data is left out until the guide is in French.

const LABEL = "text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8 border-b border-black/20 pb-4";
const SUBHEAD = "text-sm font-black uppercase tracking-[2px]";
const TEXT = "text-base font-medium leading-[1.75] text-black/75";

/** A line of the guide: plain text, **bold**, and links (only https:// or the site's own paths, which follow the page's language). */
function Spans({ spans, locale }: { spans: GuideSpan[]; locale: Locale }) {
  return spans.map((s, i) =>
    s.href ? (
      s.href.startsWith("/") ? (
        <Link key={i} href={localePath(locale, s.href)} className="text-black border-b border-black hover:opacity-50 transition-opacity">
          {brandSafe(s.text)}
        </Link>
      ) : (
        <a
          key={i}
          href={s.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-black border-b border-black hover:opacity-50 transition-opacity"
        >
          {brandSafe(s.text)}
        </a>
      )
    ) : s.bold ? (
      <strong key={i} className="font-bold text-black">
        {brandSafe(s.text)}
      </strong>
    ) : (
      <span key={i}>{brandSafe(s.text)}</span>
    ),
  );
}

/** The French page's text: the row with the French laid over it, and the parts still in English. */
export type FrenchStay = {
  row: HotelPageRow;
  english: StillEnglish<"description" | "facilities" | "guide">;
};

/** lang="en" on a French page's part that is still English; nothing otherwise. */
const langOf = (english: boolean) => (english ? { lang: "en" } : {});

/** A part still in English, wrapped to say so; otherwise no wrapper at all. */
function EnglishPart({ on, children }: { on: boolean; children: React.ReactNode }) {
  return on ? <div lang="en">{children}</div> : <>{children}</>;
}

export default function HotelDetail({
  hotel,
  locale = "en",
  french,
}: {
  /** The English row: the facts, the SEO texts and the JSON-LD are read from it. */
  hotel: HotelPageRow;
  locale?: Locale;
  /** On /fr: what the page shows. */
  french?: FrenchStay;
}) {
  const text = STAY_TEXT[locale];
  const fr = locale === "fr";
  const shown = french?.row ?? hotel;
  const stillEnglish = (part: "description" | "facilities" | "guide") => fr && (!french || french.english.has(part));
  const onRequest = hotel.kind === "home";
  const path = pathIn(locale, `/listings/${hotel.slug}`);
  const trail = [
    { name: SITE_TEXT[locale].home, href: pathIn(locale, "/") },
    { name: text.collection, href: pathIn(locale, "/listings") },
    { name: hotel.name, href: path },
  ];
  const photos = hotel.photos ?? [];
  const guide = stayGuide(shown);
  const guideEnglish = stillEnglish("guide");
  // The FAQ data says what the page shows; on /fr only once it is French.
  const faqData = guide && (!fr || !guideEnglish) ? guideFaqJsonLd(guide.faqs) : null;
  const faqSchema = faqData && fr ? { ...faqData, inLanguage: "fr" } : faqData;
  // Nuitee's section titles show as headings, even those its HTML didn't mark.
  const blocks = descriptionBlocks(shown.description);
  // The first real paragraph is set large, as the estates' intro is.
  const lead = blocks.findIndex((b) => !b.heading);
  const facilities = shown.facilities ?? [];
  // Read from Nuitee's English names, then shown in the page's language.
  const highlights = facilityHighlights(hotel.facilities ?? [], 9).map((label) => (fr ? (HIGHLIGHTS_FR[label] ?? label) : label));
  const rating = ratingLine(hotel.rating, hotel.review_count, locale);
  const ratingLabel = RATING_LABELS[locale];
  const place = stayPlace(hotel, locale);
  // The area guide for stays in Tunis (medina to Gammarth) and on Djerba.
  const areaGuide = guideForStay(hotel.city, hotel.governorate);
  // From Nuitee, as in the page's JSON-LD; shown only when known.
  const times = text.times(hotel.checkin_time, hotel.checkout_time);
  // The French SEO texts read the English facts with the French overrides.
  const seoFr = fr ? { ...hotel, seo_title: french?.row.seo_title ?? null, seo_description: french?.row.seo_description ?? null } : null;
  const alts = seoFr ? photoAltsFr(seoFr) : photoAlts(hotel);
  const filterText = FILTER_TEXT[locale];

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd data={breadcrumbSchema(trail)} />
        <JsonLd data={seoFr ? stayJsonLdFr(seoFr, SITE_URL, stillEnglish("facilities") ? null : shown.facilities) : staySchema(hotel)} />
        {seoFr && (
          <JsonLd
            data={webPageSchema({ path, englishPath: `/listings/${hotel.slug}`, name: stayTitleFr(seoFr), description: stayDescriptionFr(seoFr) })}
          />
        )}
        {faqSchema && <JsonLd data={faqSchema} />}
        <Breadcrumbs trail={trail} label={SITE_TEXT[locale].breadcrumb} />

        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-8 mb-16 border-b-2 border-black pb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-[3px] text-black/60 mb-4 block">{place}</span>
            <h1 className="text-5xl md:text-8xl font-black uppercase tracking-tighter leading-[0.95] break-words">
              {hotel.name}
            </h1>
            {areaGuide && (
              <p className="mt-6 text-base font-medium text-black/70">
                {filterText.newTo(GUIDE_PLACES[areaGuide])}{" "}
                <Link
                  href={localePath(locale, `/guides/${areaGuide}`)}
                  className="text-black font-bold border-b border-black hover:opacity-50 transition-opacity"
                >
                  {filterText.readGuide}
                </Link>
              </p>
            )}
          </div>
          <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
            <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[3px]">
              {hotel.kind === "hotel" && <Star size={14} aria-hidden className="fill-black" />}
              {stayBadge(hotel, locale)}
            </span>
            {rating && (
              // Nuitee gives the score and the count, not the site the reviews come from.
              <span className="flex flex-col items-start md:items-end gap-1">
                <span className="text-2xl md:text-3xl font-bold tracking-tight">
                  <span className="sr-only">{fr ? `${ratingLabel} : ` : `${ratingLabel}: `}</span>
                  {rating}
                </span>
                <span aria-hidden className="text-[10px] font-bold uppercase tracking-[2px] text-black/60">
                  {ratingLabel}
                </span>
              </span>
            )}
          </div>
        </div>

        {photos.length > 0 && <PropertyGallery images={photos} name={hotel.name} alts={alts} />}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 lg:gap-24 relative">
          <div className="lg:col-span-8">
            {guide ? (
              <section aria-labelledby="guide" className="mb-20 max-w-3xl">
                <h2 id="guide" className={LABEL}>
                  {brandSafe(text.guide)}
                </h2>
                <EnglishPart on={guideEnglish}>
                  <div className="flex flex-col gap-6">
                    {guide.bestFor && (
                      <p className="text-xl md:text-2xl font-medium leading-[1.4] tracking-tight">
                        <strong className="font-bold">{STAY_TEXT[guideEnglish ? "en" : locale].bestFor}</strong>{" "}
                        {brandSafe(guide.bestFor)}
                      </p>
                    )}
                    {guideBlocks(guide.body).map((b, i) =>
                      b.type === "h" ? (
                        <h3 key={i} className={`${SUBHEAD} mt-6`}>
                          {brandSafe(b.text)}
                        </h3>
                      ) : b.type === "ul" ? (
                        <ul key={i} className={`${TEXT} list-disc pl-5 flex flex-col gap-2 marker:text-black/40`}>
                          {b.items.map((item, j) => (
                            <li key={j}>
                              <Spans spans={item} locale={locale} />
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p key={i} className={TEXT}>
                          <Spans spans={b.spans} locale={locale} />
                        </p>
                      ),
                    )}
                  </div>
                  {guide.goodToKnow.length > 0 && (
                    <>
                      <h3 className={`${SUBHEAD} mt-12 mb-6`}>{STAY_TEXT[guideEnglish ? "en" : locale].goodToKnow}</h3>
                      <ul className={`${TEXT} list-disc pl-5 flex flex-col gap-3 marker:text-black/40`}>
                        {guide.goodToKnow.map((item, i) => (
                          <li key={i}>
                            <Spans spans={guideSpans(item)} locale={locale} />
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {guide.faqs.length > 0 && (
                    <>
                      <h3 className={`${SUBHEAD} mt-12 mb-6`}>{STAY_TEXT[guideEnglish ? "en" : locale].faqs}</h3>
                      <div className="flex flex-col gap-8">
                        {guide.faqs.map((f, i) => (
                          // As plain text: the FAQPage data above carries the same words.
                          <div key={i}>
                            <h4 className="text-lg font-bold tracking-tight mb-2">{brandSafe(f.q)}</h4>
                            <p className={TEXT}>{brandSafe(f.a)}</p>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </EnglishPart>
              </section>
            ) : (
              <>
                <h2 className={LABEL}>{text.about(hotel.kind)}</h2>
                <div className="flex flex-col gap-6 mb-20 max-w-3xl" {...langOf(stillEnglish("description"))}>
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
              </>
            )}

            {highlights.length > 0 && (
              <>
                <h2 className={LABEL}>{text.highlights}</h2>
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
                  {text.allFacilities(facilities.length)}
                </summary>
                <ul className="mt-6 columns-1 sm:columns-2 lg:columns-3 gap-6 text-sm font-medium text-black/75" {...langOf(stillEnglish("facilities"))}>
                  {facilities.map((f, i) => (
                    <li key={`${i}:${f}`} className="mb-2 break-inside-avoid">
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
              {onRequest ? text.onRequestNote : text.liveNote}
              <Link href={pathIn(locale, "/listings")} className="text-black border-b border-black hover:opacity-50 transition-opacity">
                {text.theCollection}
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
