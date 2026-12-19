import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { brandSafe } from "@/app/components/Brand";
import { EnglishPart } from "@/app/components/EnglishPart";
import { JsonLd, breadcrumbSchema, webPageSchema } from "@/lib/structured-data";
import { TWITTER_DEFAULTS } from "@/lib/og";
import { SITE_URL } from "@/lib/site-config";
import { getGuideIn, hasFrenchGuide, listGuides } from "@/lib/guides/queries";
import { stayCardsBySlug } from "@/lib/hotels/queries";
import { regionLabel } from "@/lib/hotels/destination-names";
import { frenchPlace } from "@/lib/hotels/labels";
import { inPlace } from "@/lib/hotels/seo-fr";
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
import { guideSlugFr, guideSlugFromFr, localePath, type Locale } from "@/lib/i18n/locales";
import { localeAlternates, ogDefaults, pathIn } from "@/lib/i18n/metadata";
import { dateLocale } from "@/lib/i18n/format";
import { NOT_FOUND_TEXT, SITE_TEXT } from "@/lib/i18n/text/shell";
import { GUIDES_TEXT } from "@/lib/i18n/text/guides";
import GuideBody, { TEXT } from "./GuideBody";

// A region guide's page, in English (/guides/<slug>) or French
// (/fr/guides/<French slug>). A French page shows the guide's French text
// once it is translated; until then it shows the English guide, marked
// lang="en", kept out of search results and unnamed by the English page's
// hreflang, so search engines never take it for a French guide.

/** The English slug a page's address names, or null when the address is not the guide's. */
function englishSlug(param: string, locale: Locale): string | null {
  if (locale === "en") return param;
  const slug = guideSlugFromFr(param);
  // /fr/guides/<English slug> is not an address of ours: the French slug is.
  return guideSlugFr(slug) === param ? slug : null;
}

export async function guideStaticParams(locale: Locale) {
  return (await listGuides()).map(({ slug }) => ({ slug: locale === "fr" ? guideSlugFr(slug) : slug }));
}

/** The guide's name in the breadcrumbs: the heading before its ": " ("Where to stay in Tunis"). */
const shortName = (g: RegionGuide) => g.heading.split(": ")[0]!.trim();

const trail = (g: RegionGuide, locale: Locale) => [
  { name: SITE_TEXT[locale].home, href: pathIn(locale, "/") },
  { name: GUIDES_TEXT[locale].heading, href: pathIn(locale, "/guides") },
  { name: shortName(g), href: pathIn(locale, `/guides/${g.slug}`) },
];

async function guideFor(param: string, locale: Locale) {
  const slug = englishSlug(param, locale);
  return slug ? getGuideIn(locale, slug) : null;
}

export async function guideMetadata(param: string, locale: Locale): Promise<Metadata> {
  const found = await guideFor(param, locale);
  if (!found) return { title: locale === "en" ? "Not Found" : NOT_FOUND_TEXT.fr.title };
  const { guide, english } = found;
  const { title, meta_description: description } = guide;
  const enPath = `/guides/${guide.slug}`;
  // hreflang only between an English guide and its French translation.
  const paired = locale === "en" ? await hasFrenchGuide(guide.slug) : !english;
  return {
    // The approved title is complete ("... | HighTunis"): the layout's template is bypassed.
    title: /HighTunis\s*$/.test(title) ? { absolute: title } : title,
    description,
    ...(paired ? { alternates: localeAlternates(locale, enPath) } : {}),
    // A French page still showing the English guide stays out of search results.
    ...(locale === "fr" && english ? { robots: { index: false, follow: true } } : {}),
    // Spread the defaults back in: Next replaces the whole openGraph object.
    openGraph: {
      ...ogDefaults(locale),
      type: "article",
      url: pathIn(locale, enPath),
      title,
      description,
      publishedTime: guide.published_at,
      modifiedTime: guide.updated_at,
    },
    twitter: { ...TWITTER_DEFAULTS, title, description },
  };
}

const day = (value: string, locale: Locale) =>
  new Date(value.length === 10 ? `${value}T12:00:00Z` : value).toLocaleDateString(dateLocale(locale), {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const LINK = "text-black border-b border-black hover:opacity-50 transition-opacity";

/** "every stay we list in Tunis", "tous nos séjours à Djerba et Médenine". */
function regionIn(region: string, locale: Locale): string {
  const label = regionLabel(region);
  return locale === "fr" ? inPlace(frenchPlace(label).replace(" & ", " et ")) : label;
}

export default async function GuideView({ slug: param, locale }: { slug: string; locale: Locale }) {
  const found = await guideFor(param, locale);
  if (!found) notFound();
  const { guide, english } = found;
  const text = GUIDES_TEXT[locale];
  // The guide's own words are English on this French page.
  const inEnglish = locale === "fr" && english;
  const lang = inEnglish ? "en" : undefined;

  const blocks = guideBodyBlocks(guide.body);
  const stays = await stayCardsBySlug(
    guideStayLinks(guide.body).map((s) => s.slug),
    locale,
  );
  const contents = blocks.flatMap((b) => (b.type === "h2" ? [b] : []));
  const published = day(guide.published_at, locale);
  const updated = day(guide.updated_at, locale);
  // The /listings region this guide is about, for the closing link.
  const region = GUIDE_REGIONS[guide.slug as RegionGuideSlug] ?? null;
  // On a French page, the FAQs are structured data only once they are French.
  const faqSchema = inEnglish ? null : guideFaqJsonLd(guide.faqs);
  const itemList = guideItemListJsonLd(guide, SITE_URL, locale);
  const path = pathIn(locale, `/guides/${guide.slug}`);
  const closing = text.closing;

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd data={guideArticleJsonLd(guide, SITE_URL, locale, !english)} />
        <JsonLd data={breadcrumbSchema(trail(guide, locale))} />
        {faqSchema && <JsonLd data={locale === "fr" ? { ...faqSchema, inLanguage: "fr" } : faqSchema} />}
        {itemList && <JsonLd data={itemList} />}
        {locale === "fr" && !english && (
          <JsonLd
            data={webPageSchema({ path, englishPath: `/guides/${guide.slug}`, name: guide.heading, description: guide.meta_description })}
          />
        )}
        <Breadcrumbs trail={trail(guide, locale)} label={SITE_TEXT[locale].breadcrumb} />

        {/* Title */}
        <div className="mb-16 border-b-2 border-black pb-8">
          <span className="text-xs font-bold uppercase tracking-[3px] text-black/60 mb-4 block">
            {text.guide} · <time dateTime={guide.published_at}>{published}</time>
            {updated !== published && (
              <>
                {" "}· {text.updated} <time dateTime={guide.updated_at}>{updated}</time>
              </>
            )}
          </span>
          <h1 lang={lang} className="text-4xl md:text-7xl font-black uppercase tracking-tighter leading-[0.95] max-w-6xl">
            {brandSafe(guide.heading)}
          </h1>
        </div>

        <div className="max-w-4xl mx-auto">
          {contents.length > 2 && (
            <nav aria-label={text.onThisPage} className="mb-16 border-l-4 border-black pl-8">
              <p className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-4">{text.onThisPage}</p>
              <ol className="flex flex-col gap-2 text-base md:text-lg font-bold">
                {contents.map((h) => (
                  <li key={h.id} lang={lang}>
                    <a href={`#${h.id}`} className="hover:opacity-50 transition-opacity">
                      {brandSafe(h.text)}
                    </a>
                  </li>
                ))}
                {guide.faqs.length > 0 && (
                  <li>
                    <a href="#faqs" className="hover:opacity-50 transition-opacity">
                      {text.faqs}
                    </a>
                  </li>
                )}
              </ol>
            </nav>
          )}

          <EnglishPart on={inEnglish}>
            <GuideBody blocks={blocks} stays={stays} locale={locale} />
          </EnglishPart>

          {guide.faqs.length > 0 && (
            <section aria-labelledby="faqs">
              <h2 id="faqs" className="text-3xl md:text-5xl font-black uppercase tracking-tighter leading-[0.95] mt-20 mb-8 scroll-mt-32">
                {text.faqs}
              </h2>
              <div lang={lang} className="flex flex-col gap-10">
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
                {closing.see}{" "}
                <Link href={localePath(locale, `/listings?region=${region}`)} className={LINK}>
                  {closing.everyStayIn(regionIn(region, locale))}
                </Link>
                {closing.or}{" "}
              </>
            ) : (
              <>
                {closing.browse}{" "}
                <Link href={localePath(locale, "/listings")} className={LINK}>
                  {closing.collection}
                </Link>
                {closing.or}{" "}
              </>
            )}
            <Link href={localePath(locale, "/contact")} className={LINK}>
              {closing.ask}
            </Link>{" "}
            {closing.suits}{" "}
            <Link href={localePath(locale, "/guides")} className={LINK}>
              {closing.ourGuides}
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
