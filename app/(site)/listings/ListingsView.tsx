import type { Metadata } from "next";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema, webPageSchema } from "@/lib/structured-data";
import ListingCard from "@/app/components/ListingCard";
import { LivePrice, LivePriceProvider } from "@/app/components/LivePrice";
import { collectionItems, ratingLine } from "@/lib/hotels/queries";
import { KIND_LABELS_BY_LOCALE, frenchPlace } from "@/lib/hotels/labels";
import { estateCategoryFr } from "@/lib/hotels/seo-fr";
import { GOVERNORATES } from "@/lib/hotels/governorates";
import { regionLabel } from "@/lib/hotels/destination-names";
import type { StayKind } from "@/lib/hotels/content";
import { GUIDE_PLACES, GUIDE_REGIONS, REGION_GUIDE_SLUGS } from "@/lib/guides/region-guides";
import { OG_LOCALE, localePath, type Locale } from "@/lib/i18n/locales";
import { localeAlternates, pathIn } from "@/lib/i18n/metadata";
import { SITE_CONFIG } from "@/lib/site-config";
import { SITE_TEXT } from "@/lib/i18n/text/shell";
import { LISTINGS_TEXT } from "@/lib/i18n/text/stay";
import ListingsFilter, { type RegionGuideLink } from "./ListingsFilter";

// /listings in either language: app/(site)/listings/page.tsx and
// app/fr/listings/page.tsx render it. Each folder has its own share image.

/** Each guide, under the region it is about: linked while that region is chosen. */
const regionGuides = (locale: Locale): Record<string, RegionGuideLink> =>
  Object.fromEntries(
    REGION_GUIDE_SLUGS.map((slug) => [GUIDE_REGIONS[slug], { href: localePath(locale, `/guides/${slug}`), place: GUIDE_PLACES[slug] }]),
  );

export function listingsMetadata(locale: Locale): Metadata {
  const text = LISTINGS_TEXT[locale];
  return {
    title: text.title,
    description: text.description,
    alternates: localeAlternates(locale, "/listings"),
    // English has never set openGraph here (the root's applies). French
    // names its language, so it sets the whole object, as /fr/services does.
    ...(locale === "fr"
      ? {
          openGraph: {
            siteName: SITE_CONFIG.name,
            type: "website",
            url: "./",
            locale: OG_LOCALE.fr,
            alternateLocale: [OG_LOCALE.en],
          },
        }
      : {}),
  };
}

const KIND_ORDER: StayKind[] = ["hotel", "dar", "home"];

/** A region filter's label: "Djerba & Médenine", "Djerba et Médenine". */
const regionIn = (locale: Locale, slug: string) => (locale === "fr" ? frenchPlace(regionLabel(slug)).replace(" & ", " et ") : regionLabel(slug));

export default async function ListingsView({ locale }: { locale: Locale }) {
  const text = LISTINGS_TEXT[locale];
  const trail = [
    { name: SITE_TEXT[locale].home, href: pathIn(locale, "/") },
    { name: text.heading, href: pathIn(locale, "/listings") },
  ];
  const items = await collectionItems(locale);
  // Only regions and kinds that have something: the governorates north to
  // south, as a guest reads the map.
  const regionOptions = GOVERNORATES.filter((g) => items.some((item) => item.region === g.slug)).map((g) => ({
    value: g.slug,
    // The name travellers know leads where there is one: "Djerba & Médenine".
    label: regionIn(locale, g.slug),
  }));
  const typeOptions = KIND_ORDER.filter((k) => items.some((item) => item.type === k)).map((k) => ({
    value: k,
    label: KIND_LABELS_BY_LOCALE[locale][k],
  }));

  return (
    <div className="bg-white min-h-screen pt-32 pb-24">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd data={breadcrumbSchema(trail)} />
        {locale === "fr" && (
          <JsonLd
            data={webPageSchema({ type: "CollectionPage", path: "/fr/listings", englishPath: "/listings", name: text.title, description: text.description })}
          />
        )}
        <Breadcrumbs trail={trail} tone="dark" label={SITE_TEXT[locale].breadcrumb} />
        <h1 className="text-title-xl leading-none font-black tracking-tighter uppercase text-black mb-12 border-b-2 border-black pb-8">
          {text.heading}
        </h1>
        {/*
          The cards are rendered here, on the server, and passed in as
          children. ListingsFilter only decides which are displayed, so the
          whole grid is in the initial HTML and the images start loading
          before any JavaScript runs.
        */}
        <LivePriceProvider>
          <ListingsFilter
            regions={items.map((item) => item.region)}
            types={items.map((item) => item.type)}
            regionOptions={regionOptions}
            typeOptions={typeOptions}
            guides={regionGuides(locale)}
          >
            {items.map((item, i) => (
              <ListingCard
                key={item.key}
                slug={item.slug}
                title={item.title}
                location={item.kind === "estate" && locale === "fr" ? frenchPlace(item.location) : item.location}
                price={
                  item.kind === "estate"
                    ? item.price
                    : item.onRequest
                      ? text.priceOnRequest
                      : <LivePrice hotelId={item.liteapiId} />
                }
                rating={item.kind === "hotel" ? ratingLine(item.rating, item.reviewCount, locale) : null}
                imageUrl={item.images[0] ?? ""}
                category={item.kind === "estate" && locale === "fr" ? estateCategoryFr(item.badge) : item.badge}
                gallery={item.images.slice(1)}
                // Four across means four cards can be above the fold on a wide
                // screen.
                priority={i < 4}
                locale={locale}
              />
            ))}
          </ListingsFilter>
        </LivePriceProvider>
      </div>
    </div>
  );
}
