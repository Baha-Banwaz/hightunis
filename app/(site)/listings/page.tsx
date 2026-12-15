import type { Metadata } from "next";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema } from "@/lib/structured-data";
import ListingCard from "@/app/components/ListingCard";
import { LivePrice, LivePriceProvider } from "@/app/components/LivePrice";
import { KIND_LABELS, collectionItems, ratingLine } from "@/lib/hotels/queries";
import { GOVERNORATES } from "@/lib/hotels/governorates";
import { regionLabel } from "@/lib/hotels/destination-names";
import type { StayKind } from "@/lib/hotels/content";
import { GUIDE_PLACES, GUIDE_REGIONS, REGION_GUIDE_SLUGS } from "@/lib/guides/region-guides";
import ListingsFilter, { type RegionGuideLink } from "./ListingsFilter";

/** Each guide, under the region it is about: linked while that region is chosen. */
const REGION_GUIDES: Record<string, RegionGuideLink> = Object.fromEntries(
  REGION_GUIDE_SLUGS.map((slug) => [GUIDE_REGIONS[slug], { href: `/guides/${slug}`, place: GUIDE_PLACES[slug] }]),
);

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "The Collection",
  description:
    "Tunisia's best-rated hotels, dars and private villas in every region, from Tabarka and Tunis to Djerba, Tozeur and the Sahara, with live prices and a concierge on hand.",
};

const KIND_ORDER: StayKind[] = ["hotel", "dar", "home"];

const TRAIL = [{ name: "Home", href: "/" }, { name: "The Collection", href: "/listings" }];

export default async function ListingsPage() {
  const items = await collectionItems();
  // Only regions and kinds that have something: the governorates north to
  // south, as a guest reads the map.
  const regionOptions = GOVERNORATES.filter((g) => items.some((item) => item.region === g.slug)).map((g) => ({
    value: g.slug,
    // The name travellers know leads where there is one: "Djerba & Médenine".
    label: regionLabel(g.slug),
  }));
  const typeOptions = KIND_ORDER.filter((k) => items.some((item) => item.type === k)).map((k) => ({
    value: k,
    label: KIND_LABELS[k],
  }));

  return (
    <div className="bg-white min-h-screen pt-32 pb-24">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd data={breadcrumbSchema(TRAIL)} />
        <Breadcrumbs trail={TRAIL} tone="dark" />
        <h1 className="text-6xl md:text-9xl font-black tracking-tighter uppercase text-black mb-12 border-b-2 border-black pb-8">
          The Collection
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
            guides={REGION_GUIDES}
          >
            {items.map((item, i) => (
              <ListingCard
                key={item.key}
                slug={item.slug}
                title={item.title}
                location={item.location}
                price={
                  item.kind === "estate"
                    ? item.price
                    : item.onRequest
                      ? "Price on request"
                      : <LivePrice hotelId={item.liteapiId} />
                }
                rating={item.kind === "hotel" ? ratingLine(item.rating, item.reviewCount) : null}
                imageUrl={item.images[0] ?? ""}
                category={item.badge}
                gallery={item.images.slice(1)}
                // Four across means four cards can be above the fold on a wide
                // screen.
                priority={i < 4}
              />
            ))}
          </ListingsFilter>
        </LivePriceProvider>
      </div>
    </div>
  );
}
