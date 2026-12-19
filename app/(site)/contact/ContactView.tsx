import { Suspense } from "react";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema, webPageSchema } from "@/lib/structured-data";
import { SITE_CONFIG } from "@/lib/site-config";
import { ContentTodo } from "@/app/components/ContentTodo";
import { placeIn } from "@/lib/hotels/labels";
import type { Locale } from "@/lib/i18n/locales";
import { localeAlternates, pathIn } from "@/lib/i18n/metadata";
import { CONTACT_TEXT } from "@/lib/i18n/text/contact";
import { SITE_TEXT } from "@/lib/i18n/text/shell";
import ContactForm from "./ContactForm";

// The contact page in either language: app/(site)/contact/page.tsx and
// app/fr/contact/page.tsx render it. Each folder has its own share image.
// The root layouts give og:title, og:description and (in French) og:locale.
export function contactMetadata(locale: Locale): Metadata {
  const text = CONTACT_TEXT[locale];
  return {
    title: text.title,
    description: text.description,
    alternates: localeAlternates(locale, "/contact"),
  };
}

// Where we are. Built from SITE_CONFIG so the footer, the llms.txt summary and
// this page can never disagree about it.
const LOCATION = `${SITE_CONFIG.headquarters.line1}, ${SITE_CONFIG.headquarters.line2}`;

// Deliberately a plain link, not an embedded map.
//
// A Google Maps iframe loads Google's scripts and sets Google's cookies on
// every single view of this page, whether or not the visitor cares where we
// are. That would put the site into cookie-banner territory for the sake of a
// decoration. Our own CSP says frame-src 'none', so any embed - Google's or
// OpenStreetMap's - is blocked at the browser anyway and would need the policy
// weakened to work.
//
// A link costs one tap, sends nothing until it is tapped, opens in the
// visitor's own maps app on a phone, and needs no third-party request, no API
// key and no CSP change. The site still makes zero third-party requests.
const DIRECTIONS_HREF = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(LOCATION)}`;

export default function ContactView({ locale }: { locale: Locale }) {
  const text = CONTACT_TEXT[locale];
  const trail = [
    { name: SITE_TEXT[locale].home, href: pathIn(locale, "/") },
    { name: text.crumb, href: pathIn(locale, "/contact") },
  ];
  const contactMethods = [
    { label: text.methods.bookings, email: SITE_CONFIG.emails.concierge },
    { label: text.methods.partners, email: SITE_CONFIG.emails.partners },
    { label: text.methods.press, email: SITE_CONFIG.emails.press },
  ];
  return (
    <div className="bg-white text-black min-h-screen pt-32 pb-24">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12 flex flex-col items-center">

        {/* Massive Header */}
        <JsonLd data={breadcrumbSchema(trail)} />
        {locale === "fr" && (
          <JsonLd
            data={webPageSchema({ type: "ContactPage", path: "/fr/contact", englishPath: "/contact", name: text.title, description: text.description })}
          />
        )}
        <Breadcrumbs trail={trail} tone="dark" label={SITE_TEXT[locale].breadcrumb} />
        <h1 className="text-[12vw] font-black uppercase tracking-tighter leading-[0.85] text-center border-b-2 border-black pb-12 w-full mb-24">
          {text.heading}
        </h1>

        <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">

          {/* Contact Methods */}
          <div className="flex flex-col border-r border-black/20 pr-0 lg:pr-10">
            <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-12">
              {text.concierge}
            </h2>

            <div className="space-y-16">
              {contactMethods.map(({ label, email }) => (
                <div key={label}>
                  <p className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-2">{label}</p>
                  <a
                    translate="no"
                    href={`mailto:${email}`}
                    className="block text-[clamp(1.05rem,5.2vw,1.75rem)] lg:text-[clamp(1.5rem,2.5vw,2.5rem)] font-black uppercase tracking-tighter hover:opacity-50 transition-opacity"
                  >
                    {email.split("@")[0]}@<wbr />
                    {email.split("@")[1]}
                  </a>
                </div>
              ))}
            </div>

            {/* Where we are, and how to reach us by phone */}
            <div className="mt-20 pt-10 border-t-2 border-black">
              <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8">
                {text.findUs}
              </h2>

              <address className="not-italic text-[clamp(1.05rem,5.2vw,1.75rem)] lg:text-[clamp(1.5rem,2.5vw,2.5rem)] font-black uppercase tracking-tighter leading-[1.1] mb-6">
                {SITE_CONFIG.headquarters.line1}
                <br />
                {placeIn(locale, SITE_CONFIG.headquarters.line2)}
              </address>

              <ContentTodo>
                Street address and postcode in Mahdia, once the registered
                entity is confirmed. The city now comes from
                SITE_CONFIG.headquarters and every page reads it from there;
                only the street line is still missing. It is also the last gap
                blocking `address.streetAddress` and `postalCode` in
                organizationSchema().
              </ContentTodo>

              <a
                href={DIRECTIONS_HREF}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-8 border-2 border-black px-8 py-5 text-[10px] font-bold uppercase tracking-[3px] hover:bg-black hover:text-white transition-colors"
              >
                {text.directions}
                <span className="sr-only">{text.newTab}</span>
              </a>

              <div className="mt-12">
                <p className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-2">
                  {text.byPhone}
                </p>
                {SITE_CONFIG.phone ? (
                  <a
                    href={`tel:${SITE_CONFIG.phone.replace(/[^+\d]/g, "")}`}
                    className="block text-[clamp(1.05rem,5.2vw,1.75rem)] lg:text-[clamp(1.5rem,2.5vw,2.5rem)] font-black uppercase tracking-tighter hover:opacity-50 transition-opacity"
                  >
                    {SITE_CONFIG.phone}
                  </a>
                ) : (
                  <ContentTodo>
                    The concierge phone number, in full international format, for
                    example +216 71 000 000. Set SITE_CONFIG.phone and it renders
                    right here as a tel: link that dials on a tap. It should also
                    go into organizationSchema() in lib/structured-data.tsx,
                    which omits `telephone` for the same reason. Nothing is shown
                    until there is a real number.
                  </ContentTodo>
                )}
              </div>
            </div>
          </div>

          {/* Form */}
          <div className="flex flex-col w-full">
            <h2 className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-12">
              {text.form}
            </h2>
            {/*
              ContactForm reads ?subject= to prefill the subject when someone
              arrives from a service on /services. useSearchParams needs a
              Suspense boundary on a prerendered page; without one this whole
              route would be forced to render on every request.
            */}
            <Suspense fallback={<div className="min-h-[36rem]" aria-hidden="true" />}>
              <ContactForm />
            </Suspense>
          </div>

        </div>
      </div>
    </div>
  );
}
