import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema } from "@/lib/structured-data";
import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { logQueryError } from "@/lib/query-log";
import { brandSafe } from "@/app/components/Brand";
import { SITE_CONFIG } from "@/lib/site-config";
import { OG_LOCALE, localePath, type Locale } from "@/lib/i18n/locales";
import { localeAlternates, pathIn } from "@/lib/i18n/metadata";
import { SERVICES_TEXT } from "@/lib/i18n/text/services";
import { SITE_TEXT } from "@/lib/i18n/text/shell";
import { webPageSchema } from "@/lib/structured-data";
import { frenchService } from "@/lib/i18n/overlay";
import { frenchColumnsMissing } from "@/lib/query-log";

type ServiceFrench = { id: string; title_fr: string | null; description_fr: string | null };

/** Each service's French text by id; empty until supabase-phase15-french.sql has run. */
async function servicesFrench(): Promise<Map<string, ServiceFrench>> {
  const { data, error } = await supabase.from("services").select("id, title_fr, description_fr").eq("published", true);
  if (frenchColumnsMissing(error)) return new Map();
  logQueryError("services (French)", error);
  return new Map(((data ?? []) as ServiceFrench[]).map((row) => [row.id, row]));
}

// The Agency Services page in either language: app/(site)/services/page.tsx
// and app/fr/services/page.tsx render it. Each folder has its own share image.
export function servicesMetadata(locale: Locale): Metadata {
  const text = SERVICES_TEXT[locale];
  return {
    title: text.title,
    description: text.description,
    alternates: localeAlternates(locale, "/services"),
    // English has never set openGraph here (the root's applies). French
    // names its language, so it sets the whole object.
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

/** Each service's photograph, by its title (as in the services table, any case). */
const SERVICE_IMAGES: Record<string, string> = {
  "social media management": "/agency/social-media.jpg",
  "content production": "/agency/content-production.jpg",
  "website design": "/agency/website-design.jpg",
  "brand strategy": "/agency/brand-strategy.jpg",
  "digital advertising": "/agency/digital-advertising.jpg",
  "influencer partnerships": "/agency/influencer-partnerships.jpg",
};
/** For a service added later without a photo of its own. */
const FALLBACK_IMAGES = Object.values(SERVICE_IMAGES);

export default async function ServicesView({ locale }: { locale: Locale }) {
  const text = SERVICES_TEXT[locale];
  const trail = [
    { name: SITE_TEXT[locale].home, href: pathIn(locale, "/") },
    { name: text.crumb, href: pathIn(locale, "/services") },
  ];
  const { data: rawServices, error } = await supabase
    .from("services")
    .select("id, title, description, icon, image_url")
    .eq("published", true)
    .order("order", { ascending: true });

  logQueryError("services", error);

  // The French site lays each service's French title and description over
  // the English (supabase-phase15-french.sql); without them, the English shows.
  const french = locale === "fr" ? await servicesFrench() : new Map<string, ServiceFrench>();
  type ServiceRow = { id: string; title: string; description: string | null; icon: string | null; image_url: string | null };
  const services = ((rawServices ?? []) as ServiceRow[]).map((service) => {
    if (locale !== "fr") return { ...service, englishTitle: service.title, english: new Set<string>() };
    const { service: shown, english } = frenchService(service, french.get(service.id) ?? null);
    return { ...shown, englishTitle: service.title, english };
  });

  // A photograph per service until the admin uploads one of the actual work
  // (a service's own image_url always wins). Unsplash photos (free licence),
  // served from /public rather than hotlinked: an external URL can be deleted
  // without warning, as two of the old hotlinked ones were.
  const imageFor = (title: string, idx: number) =>
    SERVICE_IMAGES[title.trim().toLowerCase()] ?? FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length];

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <div className="mb-24 border-b-2 border-black pb-8">
        <JsonLd data={breadcrumbSchema(trail)} />
        {locale === "fr" && (
          <JsonLd
            data={webPageSchema({ path: "/fr/services", englishPath: "/services", name: text.title, description: text.description })}
          />
        )}
        <Breadcrumbs trail={trail} tone="dark" label={SITE_TEXT[locale].breadcrumb} />
           <h1 className="text-[min(4.5rem,17vw)] md:text-[10vw] font-black uppercase tracking-tighter leading-none mb-4">
             {text.heading}
           </h1>
           <p className="text-xl md:text-3xl font-medium max-w-3xl tracking-tight">
             {text.tagline}
           </p>
           <p className="text-base font-medium max-w-2xl tracking-tight text-black/60 mt-6">
             {text.standard[0]}{" "}
             <Link href={pathIn(locale, "/listings")} className="text-black border-b border-black hover:opacity-50 transition-opacity">
               {text.standard[1]}
             </Link>
             {text.standard[2]}{" "}
             <Link href={pathIn(locale, "/about")} className="text-black border-b border-black hover:opacity-50 transition-opacity">
               {text.standard[3]}
             </Link>
             {text.standard[4]}
           </p>
        </div>

        <div className="flex flex-col gap-32">
           {services.length === 0 ? (
             <div className="text-2xl font-bold uppercase tracking-widest text-black/30">{text.empty}</div>
           ) : (
             services.map((service: any, idx: number) => (
             <div key={service.id} className={`flex flex-col ${idx % 2 === 1 ? 'md:flex-row-reverse' : 'md:flex-row'} items-center gap-12 md:gap-24`}>
                <div className="w-full md:w-1/2 relative h-[50vh] md:h-[70vh] bg-stone">
                  <Image
                    src={service.image_url || imageFor(service.englishTitle ?? "", idx)}
                    alt={service.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-cover"
                  />
                  <div className="absolute top-0 left-0 bg-black text-white px-6 py-4 text-3xl font-black">
                    {String(idx + 1).padStart(2, '0')}
                  </div>
                </div>

                <div className="w-full md:w-1/2">
                  <h2
                    lang={service.english.has("title") ? "en" : undefined}
                    className="text-[min(3rem,calc((100vw-3rem)/7.5))] md:text-7xl leading-none font-black uppercase tracking-tighter mb-8 wrap-anywhere"
                  >
                    {brandSafe(service.title)}
                  </h2>
                  <p
                    lang={service.english.has("description") ? "en" : undefined}
                    className="text-2xl md:text-3xl font-medium tracking-tight leading-[1.4] mb-12"
                  >
                    {brandSafe(service.description ?? "")}
                  </p>
                  {/*
                    Was a <button> with no handler, rendered once per service,
                    so every block on this page had a dead CTA and the page had
                    no working conversion path at all.

                    The service name rides along in the query string and the
                    contact form prefills the subject from it, so an enquiry
                    says which service it is about instead of arriving blank.
                  */}
                  <Link
                    href={localePath(locale, `/contact?subject=${encodeURIComponent(service.title)}`)}
                    className="inline-flex items-center gap-4 text-[10px] font-bold uppercase tracking-[3px] border-b-2 border-black pb-2 hover:opacity-50 transition-opacity"
                  >
                    {text.inquire} {brandSafe(service.title)} <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                </div>
             </div>
             ))
           )}
        </div>
      </div>
    </div>
  );
}
