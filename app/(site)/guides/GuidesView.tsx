import Link from "next/link";
import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { brandSafe } from "@/app/components/Brand";
import { JsonLd, breadcrumbSchema, webPageSchema } from "@/lib/structured-data";
import { getGuideIn, listGuides } from "@/lib/guides/queries";
import { localePath, type Locale } from "@/lib/i18n/locales";
import { localeAlternates, ogDefaults, pathIn } from "@/lib/i18n/metadata";
import { dateLocale } from "@/lib/i18n/format";
import { SITE_TEXT } from "@/lib/i18n/text/shell";
import { GUIDES_TEXT } from "@/lib/i18n/text/guides";

// /guides and /fr/guides: the region guides, newest words first. A guide not
// translated yet keeps its English heading and summary on the French list,
// marked lang="en".

export function guidesMetadata(locale: Locale): Metadata {
  const text = GUIDES_TEXT[locale];
  return {
    title: text.title,
    description: text.description,
    alternates: localeAlternates(locale, "/guides"),
    // English has never set openGraph here (the root's applies); French names its language.
    ...(locale === "fr" ? { openGraph: { ...ogDefaults("fr"), url: "./" } } : {}),
  };
}

const day = (value: string, locale: Locale) =>
  new Date(value.length === 10 ? `${value}T12:00:00Z` : value).toLocaleDateString(dateLocale(locale), {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export default async function GuidesView({ locale }: { locale: Locale }) {
  const text = GUIDES_TEXT[locale];
  const trail = [
    { name: SITE_TEXT[locale].home, href: pathIn(locale, "/") },
    { name: text.heading, href: pathIn(locale, "/guides") },
  ];
  const guides = await Promise.all((await listGuides()).map((g) => getGuideIn(locale, g.slug).then((found) => found ?? { guide: g, english: false })));

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd data={breadcrumbSchema(trail)} />
        {locale === "fr" && (
          <JsonLd
            data={webPageSchema({ path: "/fr/guides", englishPath: "/guides", name: text.title, description: text.description, type: "CollectionPage" })}
          />
        )}
        <Breadcrumbs trail={trail} tone="dark" label={SITE_TEXT[locale].breadcrumb} />
        <h1 className="text-title-xl leading-none font-black tracking-tighter uppercase text-black mb-12 border-b-2 border-black pb-8">
          {text.heading}
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-16">
          {guides.map(({ guide, english }) => {
            const lang = locale === "fr" && english ? "en" : undefined;
            return (
              <Link
                key={guide.slug}
                href={localePath(locale, `/guides/${guide.slug}`)}
                className="group flex flex-col border-t border-black/15 pt-8"
              >
                <span className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-3">
                  {text.guide} · <time dateTime={guide.published_at}>{day(guide.published_at, locale)}</time>
                </span>
                <h2
                  lang={lang}
                  className="text-3xl md:text-4xl font-black tracking-tighter uppercase group-hover:text-black/50 transition-colors mb-4"
                >
                  {brandSafe(guide.heading)}
                </h2>
                <p lang={lang} className="text-base font-medium text-black/60 leading-[1.6] mb-6">
                  {brandSafe(guide.meta_description)}
                </p>
                <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[2px] border-b-2 border-black pb-1 self-start group-hover:opacity-50 transition-opacity">
                  {text.read} <ArrowUpRight size={14} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
