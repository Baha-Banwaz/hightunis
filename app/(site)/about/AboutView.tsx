import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema } from "@/lib/structured-data";
import type { Metadata } from "next";
import { SITE_CONFIG } from "@/lib/site-config";
import { collectionItems } from "@/lib/hotels/queries";
import { Brand } from "@/app/components/Brand";
import { OG_LOCALE, type Locale } from "@/lib/i18n/locales";
import { localeAlternates, pathIn } from "@/lib/i18n/metadata";
import { formatNumber } from "@/lib/i18n/text";
import { ABOUT_TEXT } from "@/lib/i18n/text/about";
import { SITE_TEXT } from "@/lib/i18n/text/shell";
import { webPageSchema } from "@/lib/structured-data";

// The About page in either language: app/(site)/about/page.tsx and
// app/fr/a-propos/page.tsx render it. Each folder has its own share image.
export function aboutMetadata(locale: Locale): Metadata {
  const text = ABOUT_TEXT[locale];
  return {
    title: text.title,
    description: text.description,
    alternates: localeAlternates(locale, "/about"),
    openGraph: {
      siteName: SITE_CONFIG.name,
      type: "website",
      url: "./",
      description: text.description,
      ...(locale === "fr" ? { locale: OG_LOCALE.fr, alternateLocale: [OG_LOCALE.en] } : {}),
    },
  };
}

const SOCIAL_LINKS = [
  { label: "Instagram", href: SITE_CONFIG.social.instagram },
  { label: "TikTok", href: SITE_CONFIG.social.tiktok },
  { label: "LinkedIn", href: SITE_CONFIG.social.linkedin },
].filter((s) => s.href);

// No people are named on this page: the business speaks as "our team".
export default async function AboutView({ locale }: { locale: Locale }) {
  const text = ABOUT_TEXT[locale];
  const trail = [
    { name: SITE_TEXT[locale].home, href: pathIn(locale, "/") },
    { name: text.crumb, href: pathIn(locale, "/about") },
  ];
  // The same list /listings shows, so the count always matches the collection.
  const stays = (await collectionItems(locale)).length;

  return (
    <div className="bg-black text-white min-h-screen pt-32 pb-24 overflow-hidden">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        
        {/* Giant Intro */}
        <div className="flex flex-col mb-32 border-b-2 border-white pb-16">
        <JsonLd data={breadcrumbSchema(trail)} />
        {locale === "fr" && (
          <JsonLd
            data={webPageSchema({ type: "AboutPage", path: "/fr/a-propos", englishPath: "/about", name: text.title, description: text.description })}
          />
        )}
        <Breadcrumbs trail={trail} tone="light" label={SITE_TEXT[locale].breadcrumb} />
          <span className="text-[10px] font-bold uppercase tracking-[3px] text-white/50 mb-12 block">{text.eyebrow}</span>
          <h1 className="text-[10vw] font-black uppercase tracking-tighter leading-[0.85]">
              <span className="block w-full">{text.heading[0]}</span>
              <span className="block w-full text-right">{text.heading[1]}</span>
              <span className="block w-full text-center">{text.heading[2]}</span>
            </h1>
        </div>

        {/* Story Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 md:gap-32">
          
          <div className="lg:col-span-5 relative h-[60vh] md:h-[90vh] bg-stone">
             <Image
              src="/about-courtyard.jpg"
              alt={text.photoAlt}
              fill
              sizes="(max-width: 1024px) 100vw, 42vw"
              className="object-cover"
            />
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center">
             <h2 className="text-4xl md:text-6xl font-black uppercase tracking-tighter mb-12">
               {text.storyHeading}
             </h2>
             <div className="text-xl md:text-3xl font-medium tracking-tight space-y-8 leading-[1.3] text-white/80">
               {text.story.map((paragraph) => (
                 <p key={paragraph}>{paragraph}</p>
               ))}
               <p>
                 <Brand />{text.storyBrand}
               </p>
             </div>
             
             <div className="mt-24 border-t border-white/20 pt-16 flex justify-between items-end">
               <div>
                 <span className="text-[10px] font-bold uppercase tracking-[3px] text-white/60 mb-4 block">{text.founded}</span>
                 <p className="text-3xl font-black tracking-tighter uppercase">{SITE_CONFIG.foundedYear}</p>
               </div>
               <div>
                 <span className="text-[10px] font-bold uppercase tracking-[3px] text-white/60 mb-4 block">{text.headquarters}</span>
                 <p className="text-3xl font-black tracking-tighter uppercase text-right">{SITE_CONFIG.headquarters.line1}</p>
               </div>
             </div>
          </div>

        </div>

        {/* At a glance: plain facts, as text, for readers, search engines and AI assistants */}
        <section aria-labelledby="at-a-glance" className="mt-32 pt-16 border-t-2 border-white">
          <h2 id="at-a-glance" className="text-4xl md:text-6xl font-black uppercase tracking-tighter mb-16">
            <Brand />{text.glanceHeading}
          </h2>
          <dl className="grid grid-cols-1 md:grid-cols-12 gap-x-16 text-lg md:text-xl font-medium tracking-tight leading-[1.5] text-white/80">
            <dt className="md:col-span-4 text-[10px] font-bold uppercase tracking-[3px] text-white/60 pt-8 md:border-t border-white/20">{text.whatWeDo}</dt>
            <dd className="md:col-span-8 pt-3 md:pt-7 pb-8 border-b md:border-b-0 md:border-t border-white/20">
              {text.whatWeDoText}
            </dd>

            <dt className="md:col-span-4 text-[10px] font-bold uppercase tracking-[3px] text-white/60 pt-8 md:border-t border-white/20">{text.foundedBased}</dt>
            <dd className="md:col-span-8 pt-3 md:pt-7 pb-8 border-b md:border-b-0 md:border-t border-white/20">
              {text.foundedBasedText}
            </dd>

            {stays > 0 && (
              <>
                <dt className="md:col-span-4 text-[10px] font-bold uppercase tracking-[3px] text-white/60 pt-8 md:border-t border-white/20">{text.collection}</dt>
                <dd className="md:col-span-8 pt-3 md:pt-7 pb-8 border-b md:border-b-0 md:border-t border-white/20">
                  <Link href={pathIn(locale, "/listings")} className="border-b border-white/60 hover:text-white transition-colors">
                    {text.stays(stays, formatNumber(locale, stays))}
                  </Link>
                  {text.collectionRest}
                </dd>
              </>
            )}

            <dt className="md:col-span-4 text-[10px] font-bold uppercase tracking-[3px] text-white/60 pt-8 md:border-t border-white/20">{text.howBooking}</dt>
            <dd className="md:col-span-8 pt-3 md:pt-7 pb-8 border-b md:border-b-0 md:border-t border-white/20">
              <p className="mb-4">{text.twoWays}</p>
              <ol className="space-y-6 list-decimal pl-6 marker:text-white/50 marker:font-bold">
                <li>
                  <span className="text-white">{text.online}</span>{text.onlineText}
                </li>
                <li>
                  <span className="text-white">{text.throughUs}</span>{text.throughUsText}
                  <ul className="mt-3 space-y-2 list-disc pl-5 marker:text-white/40 text-base md:text-lg">
                    {text.notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </li>
              </ol>
            </dd>

            <dt className="md:col-span-4 text-[10px] font-bold uppercase tracking-[3px] text-white/60 pt-8 md:border-t border-white/20">{text.properties}</dt>
            <dd className="md:col-span-8 pt-3 md:pt-7 pb-8 border-b md:border-b-0 md:border-t border-white/20">
              {text.propertiesText}
            </dd>

            <dt className="md:col-span-4 text-[10px] font-bold uppercase tracking-[3px] text-white/60 pt-8 md:border-t md:border-b border-white/20">{text.contact}</dt>
            <dd className="md:col-span-8 pt-3 md:pt-7 pb-8 md:border-t md:border-b border-white/20">
              <a translate="no" href={`mailto:${SITE_CONFIG.emails.hello}`} className="border-b border-white/60 hover:text-white transition-colors">
                {SITE_CONFIG.emails.hello}
              </a>
              <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm font-bold uppercase tracking-widest">
                {SOCIAL_LINKS.map(({ label, href }) => (
                  <li key={label}>
                    <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-white/50 transition-colors">
                      {label}
                      <span className="sr-only">{text.newTab}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </dd>
          </dl>
        </section>

      </div>
    </div>
  );
}
