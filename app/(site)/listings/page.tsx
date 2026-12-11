import type { Metadata } from "next";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema } from "@/lib/structured-data";
import ListingCard from "@/app/components/ListingCard";
import { LivePrice, LivePriceProvider } from "@/app/components/LivePrice";
import { collectionItems, ratingLine } from "@/lib/hotels/queries";
import { DESTINATION_SEED } from "@/lib/planner/destinations-seed";
import ListingsFilter from "./ListingsFilter";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "The Collection",
  description:
    
    "Tunisia's best-rated hotels, from Tunis and Sidi Bou Said to Djerba, Hammamet and the Sahara, with live prices and a concierge on hand.",
};

// North to south, as a guest reads the map.
const TAB_ORDER = [...DESTINATION_SEED].sort((a, b) => b.lat - a.lat).map((d) => d.name);

const TRAIL = [{ name: "Home", href: "/" }, { name: "The Collection", href: "/listings" }];

export default async function ListingsPage() {
  const items = await collectionItems();
  const hotelIds = items.flatMap((item) => (item.kind === "hotel" ? [item.liteapiId] : []));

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
        <LivePriceProvider hotelIds={hotelIds}>
          <ListingsFilter categories={items.map((item) => item.tab)} order={TAB_ORDER}>
            {items.map((item, i) => (
              <ListingCard
                key={item.key}
                slug={item.slug}
                title={item.title}
                location={item.location}
                price={item.kind === "hotel" ? <LivePrice hotelId={item.liteapiId} /> : item.price}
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
