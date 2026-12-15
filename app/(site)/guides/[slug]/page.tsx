import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { brandSafe } from "@/app/components/Brand";
import { JsonLd, breadcrumbSchema } from "@/lib/structured-data";
import { OG_DEFAULTS, TWITTER_DEFAULTS } from "@/lib/og";
import { SITE_URL } from "@/lib/site-config";
import { getGuide, listGuides } from "@/lib/guides/queries";
import { stayCardsBySlug } from "@/lib/hotels/queries";
import { regionLabel } from "@/lib/hotels/destination-names";
import { guideFaqJsonLd } from "@/lib/hotels/stay-guides";
import {
  GUIDE_REGIONS,
  guideArticleJsonLd,
  guideBodyBlocks,
  guideItemListJsonLd,
  guideStayLinks,
  type RegionGuide,
  type RegionGuideSlug,
} from "@/lib/guides/region-guides";
import GuideBody, { TEXT } from "./GuideBody";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await listGuides()).map(({ slug }) => ({ slug }));
}

/** The guide's name in the breadcrumbs: the heading before its ": " ("Where to stay in Tunis"). */
const shortName = (g: RegionGuide) => g.heading.split(": ")[0]!.trim();

const trail = (g: RegionGuide) => [
  { name: "Home", href: "/" },
  { name: "Guides", href: "/guides" },
  { name: shortName(g), href: `/guides/${g.slug}` },
];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const guide = await getGuide(slug);
  if (!guide) return { title: "Not Found" };
  const { title, meta_description: description } = guide;
  return {
    // The approved title is complete ("... | HighTunis"): the layout's template is bypassed.
    title: { absolute: title },
    description,
    // Spread the defaults back in: Next replaces the whole openGraph object.
    openGraph: {
      ...OG_DEFAULTS,
      type: "article",
      url: `/guides/${slug}`,
      title,
      description,
      publishedTime: guide.published_at,
      modifiedTime: guide.updated_at,
    },
    twitter: { ...TWITTER_DEFAULTS, title, description },
  };
}

const day = (value: string) =>
  new Date(value.length === 10 ? `${value}T12:00:00Z` : value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const LINK = "text-black border-b border-black hover:opacity-50 transition-opacity";

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = await getGuide(slug);
  if (!guide) notFound();

  const blocks = guideBodyBlocks(guide.body);
  const stays = await stayCardsBySlug(guideStayLinks(guide.body).map((s) => s.slug));
  const contents = blocks.flatMap((b) => (b.type === "h2" ? [b] : []));
  const published = day(guide.published_at);
  const updated = day(guide.updated_at);
  // The /listings region this guide is about, for the closing link.
  const region = GUIDE_REGIONS[guide.slug as RegionGuideSlug] ?? null;
  const faqSchema = guideFaqJsonLd(guide.faqs);
  const itemList = guideItemListJsonLd(guide, SITE_URL);

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd data={guideArticleJsonLd(guide, SITE_URL)} />
        <JsonLd data={breadcrumbSchema(trail(guide))} />
        {faqSchema && <JsonLd data={faqSchema} />}
        {itemList && <JsonLd data={itemList} />}
        <Breadcrumbs trail={trail(guide)} />

        {/* Title */}
        <div className="mb-16 border-b-2 border-black pb-8">
          <span className="text-xs font-bold uppercase tracking-[3px] text-black/60 mb-4 block">
            Guide · <time dateTime={guide.published_at}>{published}</time>
            {updated !== published && (
              <>
                {" "}· Updated <time dateTime={guide.updated_at}>{updated}</time>
              </>
            )}
          </span>
          <h1 className="text-4xl md:text-7xl font-black uppercase tracking-tighter leading-[0.95] max-w-6xl">
            {brandSafe(guide.heading)}
          </h1>
        </div>

        <div className="max-w-4xl mx-auto">
          {contents.length > 2 && (
            <nav aria-label="On this page" className="mb-16 border-l-4 border-black pl-8">
              <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-4">On this page</h2>
              <ol className="flex flex-col gap-2 text-base md:text-lg font-bold">
                {contents.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`} className="hover:opacity-50 transition-opacity">
                      {brandSafe(h.text)}
                    </a>
                  </li>
                ))}
                {guide.faqs.length > 0 && (
                  <li>
                    <a href="#faqs" className="hover:opacity-50 transition-opacity">
                      FAQs
                    </a>
                  </li>
                )}
              </ol>
            </nav>
          )}

          <GuideBody blocks={blocks} stays={stays} />

          {guide.faqs.length > 0 && (
            <section aria-labelledby="faqs">
              <h2 id="faqs" className="text-3xl md:text-5xl font-black uppercase tracking-tighter leading-[0.95] mt-20 mb-8 scroll-mt-32">
                FAQs
              </h2>
              <div className="flex flex-col gap-10">
                {guide.faqs.map((f, i) => (
                  // As plain text: the FAQPage data above carries the same words.
                  <div key={i}>
                    <h3 className="text-xl md:text-2xl font-bold tracking-tight mb-3">{brandSafe(f.q)}</h3>
                    <p className={TEXT}>{brandSafe(f.a)}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <p className="mt-16 pt-8 border-t-2 border-black text-lg font-medium leading-[1.7] text-black/70">
            {region ? (
              <>
                See{" "}
                <Link href={`/listings?region=${region}`} className={LINK}>
                  every stay we list in {regionLabel(region)}
                </Link>
                , or{" "}
              </>
            ) : (
              <>
                Browse{" "}
                <Link href="/listings" className={LINK}>
                  the full collection
                </Link>
                , or{" "}
              </>
            )}
            <Link href="/contact" className={LINK}>
              ask the concierge
            </Link>{" "}
            what suits your dates. More in{" "}
            <Link href="/guides" className={LINK}>
              our guides
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
