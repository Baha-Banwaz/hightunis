import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { SITE_CONFIG } from "@/lib/site-config";
import { localePath, type Locale } from "@/lib/i18n/locales";
import { pathIn } from "@/lib/i18n/metadata";
import { THANK_YOU_TEXT } from "@/lib/i18n/text/contact";
import { SITE_TEXT } from "@/lib/i18n/text/shell";

// Where every enquiry form lands: /thank-you, and /fr/merci from the French
// site. Neither is indexed, so they name no other language (no hreflang).
export function thankYouMetadata(locale: Locale): Metadata {
  const text = THANK_YOU_TEXT[locale];
  return {
    title: text.title,
    description: text.description,
    // A confirmation page has no value in search and would look like a dead end
    // if someone landed on it cold.
    robots: "noindex, follow",
  };
}

export default function ThankYouView({ locale }: { locale: Locale }) {
  const text = THANK_YOU_TEXT[locale];
  const trail = [
    { name: SITE_TEXT[locale].home, href: pathIn(locale, "/") },
    { name: text.contactCrumb, href: pathIn(locale, "/contact") },
    { name: text.crumb, href: pathIn(locale, "/thank-you") },
  ];

  return (
    <div className="bg-white text-black min-h-screen pt-32 pb-24">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <Breadcrumbs trail={trail} label={SITE_TEXT[locale].breadcrumb} />

        <p className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8">
          {text.eyebrow}
        </p>
        <h1 className="text-6xl md:text-9xl font-black uppercase tracking-tighter leading-none border-b-2 border-black pb-8 mb-12">
          {text.heading}
        </h1>

        <div className="max-w-3xl">
          <p className="text-xl md:text-3xl font-medium tracking-tight leading-[1.35] mb-14">
            {text.lead}
          </p>

          {/* The single next step, stated plainly. */}
          <div className="border-2 border-black p-8 md:p-10 mb-14">
            <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-4">
              {text.nextTitle}
            </h2>
            <p className="text-lg md:text-xl font-medium leading-[1.6] mb-6">
              {text.nextBody}
            </p>
            {/* TODO_CONTENT_NEEDED: the response time you want to commit to
                publicly, for example "within one working day". Deliberately
                omitted rather than guessed: a promise here is one a guest will
                hold you to. */}
            <p className="text-sm font-bold uppercase tracking-[2px] text-black/60">
              {text.urgent}{" "}
              <a
                translate="no"
                href={`mailto:${SITE_CONFIG.emails.concierge}`}
                className="text-black border-b border-black hover:opacity-50 transition-opacity"
              >
                {SITE_CONFIG.emails.concierge}
              </a>
            </p>
          </div>

          <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-6">
            {text.waitTitle}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-black/20 border-2 border-black">
            {text.destinations.map((d) => {
              const href = localePath(locale, d.href);
              // The journal is in English only: say so to the browser too.
              const other = locale === "fr" && !href.startsWith("/fr");
              return (
                <Link
                  key={d.href}
                  href={href}
                  hrefLang={other ? "en" : undefined}
                  className="group bg-white p-8 hover:bg-black hover:text-white transition-colors"
                >
                  <span className="text-2xl font-black uppercase tracking-tighter block mb-3">{d.label}</span>
                  <span className="text-sm font-medium leading-[1.6] text-black/60 group-hover:text-white/70 transition-colors">
                    {d.note}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
