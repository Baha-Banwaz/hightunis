import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { homepageItems, ratingLine } from "@/lib/hotels/queries";
import { RATING_LABELS } from "@/lib/hotels/labels";
import { LivePrice, LivePriceProvider } from "@/app/components/LivePrice";
// Imported directly, not through next/dynamic. framer-motion is already in a
// chunk of its own with this component, and on other routes that chunk is only
// ever fetched as a low-priority prefetch of this route, well after their own
// render. Deferring it here measured no gain and put a chunk hop in front of
// the one page that needs it immediately.
import HomeHero from "./HomeHero";
import type { Metadata } from "next";
import HoverGallery from "@/app/components/HoverGallery";
import { CaseStudies } from "@/app/components/CaseStudies";
import { FAQ_ITEMS, Faq } from "@/app/components/Faq";
import type { Locale } from "@/lib/i18n/locales";
import { localeAlternates, ogDefaults, pathIn } from "@/lib/i18n/metadata";
import { FAQ_ITEMS_FR, HOME_TEXT } from "@/lib/i18n/text/home";
import { SITE_TEXT } from "@/lib/i18n/text/shell";
import { JsonLd, webPageSchema } from "@/lib/structured-data";

// The home page in either language: app/(site)/page.tsx and app/fr/page.tsx
// each render it, and each keeps its own literal revalidate.

// The root layout uses alternates.canonical "./", which resolves against the
// current route. That works everywhere except here: on Vercel the root page
// re-renders under the internal path /index, so "./" produced
// https://www.hightunis.com/index as both the canonical and og:url. Pinning
// the root explicitly is the only place this is needed; nested routes have no
// such ambiguity. The French home (/fr) is pinned the same way.
//
// openGraph must be repeated in full rather than partially overridden: Next
// REPLACES the whole object when a segment defines one.
export function homeMetadata(locale: Locale): Metadata {
  const url = pathIn(locale, "/");
  return {
    description: HOME_TEXT[locale].metaDescription,
    alternates: localeAlternates(locale, "/"),
    openGraph: { ...ogDefaults(locale), url },
  };
}

export default async function HomeView({ locale }: { locale: Locale }) {
  const text = HOME_TEXT[locale];
  const href = (enPath: string) => pathIn(locale, enPath);
  const items = await homepageItems(9, locale);
  const hiddenOnMobile = Math.max(items.length - 3, 0);

  return (
    <div className="bg-white min-h-screen">
      {locale === "fr" && (
        <JsonLd
          data={webPageSchema({
            path: "/fr",
            englishPath: "/",
            name: `HighTunis | ${SITE_TEXT.fr.tagline}`,
            description: text.metaDescription,
          })}
        />
      )}

      <HomeHero />

      {/* 3. CURATED ESTATES CATALOG */}
      <section className="bg-white py-32 px-6 lg:px-12 max-w-[1600px] mx-auto">
        <div className="flex items-center justify-between mb-16 border-b-2 border-black pb-8">
          <h2 className="text-[2.5rem] md:text-[clamp(2.75rem,4.4vw,4.75rem)] font-medium leading-[1.05] tracking-[-0.025em] text-black">
            {text.collectionHeading[0]}<br/>{text.collectionHeading[1]}
          </h2>
          <Link href={href("/listings")} className="group relative flex items-center justify-center w-24 h-24 md:w-32 md:h-32 rounded-full border border-black hover:bg-black hover:text-white transition-all duration-500">
            <span className="text-[10px] md:text-xs font-bold uppercase tracking-widest">{text.viewAll}</span>
            <ArrowUpRight size={16} className="absolute opacity-0 group-hover:opacity-100 group-hover:translate-x-4 group-hover:-translate-y-4 transition-all duration-500" />
          </Link>
        </div>

        {/* Catalog Grid. Hotel prices are fetched live once the page opens. */}
        <LivePriceProvider>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-16">
            {items.length === 0 ? (
              <div className="col-span-full h-[55vh] flex items-center justify-center">
                <div className="text-xl font-bold uppercase tracking-widest opacity-50">{text.noStays}</div>
              </div>
            ) : (
              items.map((item, idx) => {
                const mobileHiddenClass = idx > 2 ? "hidden md:flex" : "flex";
                const rating = item.kind === "hotel" ? ratingLine(item.rating, item.reviewCount, locale) : null;

                return (
                  <Link key={item.key} href={href(`/listings/${item.slug}`)} className={`group ${mobileHiddenClass} flex-col cursor-pointer`}>
                    <div className="relative mb-5">
                      <HoverGallery
                        images={item.images}
                        alt={item.title}
                        sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      />
                      <div className="absolute top-4 left-4 bg-black text-white px-3 py-1.5 text-[9px] font-bold uppercase tracking-[2px]">
                        {item.badge}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <h3 className="text-xl md:text-2xl font-medium tracking-[-0.02em] text-black group-hover:text-black/50 transition-colors duration-300">{item.title}</h3>
                      {rating && (
                        <span className="text-[11px] font-bold tracking-[1px] text-black/60">
                          <span className="sr-only">{RATING_LABELS[locale]}: </span>
                          {rating}
                        </span>
                      )}
                      <div className="flex justify-between items-center gap-4 mt-2">
                        <span className="text-[10px] font-bold uppercase tracking-[2px] text-black/60">{item.location}</span>
                        <span className="text-sm font-bold text-black tracking-tight shrink-0">
                          {item.kind === "estate"
                            ? item.price
                            : item.onRequest
                              ? text.priceOnRequest
                              : <LivePrice hotelId={item.liteapiId} />}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </LivePriceProvider>

        {/* Mobile-only: Discover More CTA */}
        <div className="md:hidden flex flex-col items-center mt-16 pt-10 border-t border-black/10">
          {hiddenOnMobile > 0 && (
            <p className="text-xs font-bold uppercase tracking-[3px] text-black/60 mb-6">
              {text.moreStays(hiddenOnMobile)}
            </p>
          )}
          <Link
            href={href("/listings")}
            className="group inline-flex items-center gap-3 bg-black text-white px-10 py-4 text-xs font-bold uppercase tracking-[3px] hover:bg-black/80 transition-colors duration-300"
          >
            {text.discoverAll}
            <ArrowUpRight size={16} className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform duration-300" />
          </Link>
        </div>
      </section>

      {/* 4. SERVICES CALLOUT - GIANT TYPOGRAPHY */}
      <section className="bg-black text-white py-40 px-6 lg:px-12 flex flex-col md:flex-row items-center justify-between gap-16">
        <div className="w-full md:w-1/2">
          <h2 className="text-[8vw] md:text-[6vw] font-black leading-[0.9] tracking-tighter uppercase mb-12">
            {text.agencyHeading[0]}<br/>{text.agencyHeading[1]}
          </h2>
          <p className="text-lg md:text-2xl font-medium tracking-tight max-w-lg mb-12">
            {text.agencyBody}
          </p>
          <Link href={href("/services")} className="inline-flex items-center gap-4 text-sm font-bold uppercase tracking-widest border-b border-white pb-2 hover:text-white/50 hover:border-white/50 transition-colors">
            {text.agencyLink} <ArrowUpRight size={18} />
          </Link>
        </div>
        <div className="w-full md:w-1/2 relative h-[50vh] md:h-[70vh]">
          <Image
            src="/beyond-ceramic-tiles.jpg"
            alt={text.tilesAlt}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
      </section>

      {/*
        Both render nothing on the live site until their content exists, and
        show a TODO panel in development. Empty by design: see the notes in
        each component. They sit here, after the work and before the footer,
        because that is where someone deciding whether to enquire is.
      */}
      <CaseStudies />
      <Faq items={locale === "fr" ? FAQ_ITEMS_FR : FAQ_ITEMS} heading={text.faqHeading} />

    </div>
  );
}
