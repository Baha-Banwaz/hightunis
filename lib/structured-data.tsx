import { SITE_CONFIG, SITE_URL } from "./site-config";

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
export function organizationSchema() {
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
    areaServed: { "@type": "Country", name: "Tunisia" },
    sameAs: [SITE_CONFIG.social.instagram, SITE_CONFIG.social.tiktok, SITE_CONFIG.social.linkedin],
    description: SITE_CONFIG.summary,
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
 * (dars, guest houses) or a LodgingBusiness (villas, homes). Only what
 * Nuitee gives: name, address as one line, coordinates and, for hotels, the
 * official star rating.
 * Guest review scores are Nuitee's aggregate, not reviews collected here, so
 * they are not claimed as aggregateRating.
 */
export function hotelSchema(hotel: {
  kind?: "hotel" | "dar" | "home";
  name: string;
  slug: string;
  address: string | null;
  city: string | null;
  lat: number | string | null;
  lng: number | string | null;
  stars: number | string | null;
  photos: string[] | null;
}) {
  const lat = Number(hotel.lat);
  const lng = Number(hotel.lng);
  const stars = Number(hotel.stars);
  return {
    "@context": "https://schema.org",
    "@type": hotel.kind === "dar" ? "BedAndBreakfast" : hotel.kind === "home" ? "LodgingBusiness" : "Hotel",
    name: hotel.name,
    url: `${SITE_URL}/listings/${hotel.slug}`,
    image: (hotel.photos ?? []).slice(0, 3),
    address: {
      "@type": "PostalAddress",
      ...(hotel.address ? { streetAddress: hotel.address } : {}),
      ...(hotel.city ? { addressLocality: hotel.city } : {}),
      addressCountry: "TN",
    },
    ...(hotel.lat !== null && hotel.lng !== null && Number.isFinite(lat) && Number.isFinite(lng)
      ? { geo: { "@type": "GeoCoordinates", latitude: lat, longitude: lng } }
      : {}),
    ...((hotel.kind ?? "hotel") === "hotel" && Number.isFinite(stars) && stars > 0 ? { starRating: { "@type": "Rating", ratingValue: stars } } : {}),
  };
}
