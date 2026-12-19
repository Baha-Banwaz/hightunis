import { SITE_CONFIG, SITE_URL } from "./site-config";
import { stayJsonLd, type SeoStay } from "./hotels/seo";
import type { Locale } from "./i18n/locales";
import { SITE_TEXT } from "./i18n/text/shell";

/**
 * JSON-LD. Every value here is either a verified fact from the site or is
 * absent. Nothing is guessed: a wrong address in structured data is worse
 * than none, because search engines will publish it.
 *
 * TODO_CONTENT_NEEDED markers sit beside the fields that are missing. They are
 * comments, not emitted values, so the markup stays valid.
 */

export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      // Values come from our own config and database, never from user input.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

/**
 * The business itself, as a TravelAgency (a schema.org subtype of
 * LocalBusiness). Rendered once, in the root layout, so it is on every page.
 *
 * The type is the accurate one: HighTunis arranges stays with properties on a
 * client's behalf rather than supplying accommodation itself, so
 * LodgingBusiness or Hotel would be a wrong claim.
 *
 * Deliberately absent: founder, employee (no person is named anywhere on the
 * site), aggregateRating and review (we collect no reviews of our own).
 *
 * TODO_CONTENT_NEEDED, not emitted until supplied (an invented value is worse
 * than none, because search engines publish it): legalName, the street
 * address and postcode in Mahdia, telephone, openingHoursSpecification, geo.
 */
export function organizationSchema(locale: Locale = "en") {
  const text = SITE_TEXT[locale];
  return {
    "@context": "https://schema.org",
    "@type": "TravelAgency",
    "@id": `${SITE_URL}/#business`,
    name: SITE_CONFIG.name,
    url: SITE_URL,
    logo: `${SITE_URL}/icons/icon-512.png`,
    email: SITE_CONFIG.emails.hello,
    foundingDate: String(SITE_CONFIG.foundedYear),
    address: {
      "@type": "PostalAddress",
      addressLocality: SITE_CONFIG.headquarters.line1,
      addressCountry: "TN",
    },
    areaServed: { "@type": "Country", name: text.country },
    sameAs: [SITE_CONFIG.social.instagram, SITE_CONFIG.social.tiktok, SITE_CONFIG.social.linkedin],
    description: text.summary,
    // The languages the team answers guests in.
    knowsLanguage: ["en", "fr", "ar"],
  };
}

/**
 * A French page's own node, to say its language. schema.org gives
 * inLanguage to creative works (WebPage, Article, FAQPage), not to Hotel,
 * BreadcrumbList or the business, so the page carries it. English pages have
 * never had one and still don't.
 */
export function webPageSchema(page: {
  path: string;
  englishPath: string;
  name: string;
  description: string;
  type?: "WebPage" | "AboutPage" | "CollectionPage" | "ContactPage";
}) {
  const url = (path: string) => `${SITE_URL}${path === "/" ? "" : path}`;
  return {
    "@context": "https://schema.org",
    "@type": page.type ?? "WebPage",
    "@id": `${url(page.path)}#webpage`,
    url: url(page.path),
    name: page.name,
    description: page.description,
    inLanguage: "fr",
    isPartOf: { "@type": "WebSite", name: SITE_CONFIG.name, url: SITE_URL },
    about: { "@id": `${SITE_URL}/#business` },
    translationOfWork: { "@type": "WebPage", url: url(page.englishPath), inLanguage: "en" },
  };
}

export function breadcrumbSchema(trail: { name: string; href: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.href === "/" ? "" : c.href}`,
    })),
  };
}

export function articleSchema(post: {
  title: string;
  slug: string;
  excerpt?: string | null;
  cover_image?: string | null;
  published_at?: string | null;
  created_at?: string | null;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt ?? undefined,
    image: post.cover_image ?? `${SITE_URL}/og.jpg`,
    datePublished: post.published_at ?? post.created_at ?? undefined,
    dateModified: post.published_at ?? post.created_at ?? undefined,
    mainEntityOfPage: { "@type": "WebPage", "@id": `${SITE_URL}/blog/${post.slug}` },
    // TODO_CONTENT_NEEDED: a named author. Posts carry no author column, so
    // the organisation is credited rather than inventing a person.
    author: { "@type": "Organization", name: SITE_CONFIG.name, url: SITE_URL },
    publisher: {
      "@type": "Organization",
      name: SITE_CONFIG.name,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/icons/icon-512.png` },
    },
  };
}

/**
 * A stay the site lists (from Nuitee's content): a Hotel, a BedAndBreakfast
 * (dars, guest houses) or a LodgingBusiness (villas, homes, tent camps), built
 * by lib/hotels/seo.ts from the stored data only. No geo (no page shows a
 * map), no starRating (Nuitee doesn't say its stars are the official
 * classification), and no aggregateRating or review: the guest scores come
 * from other sites, which Google forbids marking up as ours.
 */
export function staySchema(stay: SeoStay) {
  return stayJsonLd(stay, SITE_URL);
}

/**
 * One of our own estates (public.properties): the same rules, from the
 * fields the admin fills in.
 */
export function estateSchema(estate: {
  name: string;
  slug: string;
  location: string | null;
  description: string;
  images: string[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    name: estate.name,
    url: `${SITE_URL}/listings/${estate.slug}`,
    description: estate.description,
    image: estate.images.map((src) => (src.startsWith("/") ? `${SITE_URL}${src}` : src)).filter((src) => /^https:\/\//.test(src)).slice(0, 5),
    address: {
      "@type": "PostalAddress",
      ...(estate.location ? { addressLocality: estate.location } : {}),
      addressCountry: "TN",
    },
  };
}
