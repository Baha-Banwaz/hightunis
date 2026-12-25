// Central place for brand facts and contact details used across the site.
// The fallback only applies if NEXT_PUBLIC_SITE_URL is unset. It feeds
// metadataBase, every canonical and OG URL, sitemap.xml and robots.txt, so it
// must be a domain we actually own, and it must match the env var exactly.
//
// www is canonical: hightunis.com 308-redirects to www.hightunis.com. Dropping
// the www here would emit canonical tags pointing at a URL that redirects,
// which splits the signal search engines use to pick one address.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.hightunis.com";

export const SITE_CONFIG = {
  name: "HighTunis",
  tagline: "Tunisia's Luxury",
  description: "Luxury stays, curated experiences, unforgettable moments.",
  foundedYear: 2022,
  // One factual sentence about the business, word for word in the
  // Organization JSON-LD (every page) and the About page's meta description,
  // so search engines and AI assistants read the same claim everywhere.
  summary:
    "HighTunis is a Tunisia luxury travel concierge, founded in 2022 and based in Mahdia, that curates and books boutique hotels, dars and private villas across the country.",
  // Where the business is registered and operates from. Every page that
  // states the location reads this: the footer, About, the privacy and terms
  // pages, the About share card, llms.txt and organizationSchema(). It is
  // deliberately the only place the city is written down, because the three
  // of them used to disagree.
  //
  // Not the same thing as where the properties are. Listings copy naming
  // Sidi Bou Said, Tozeur or Bizerte is describing the collection, not us.
  headquarters: {
    line1: "Mahdia",
    line2: "Tunisia",
  },
  // No phone number has ever existed in this codebase. Set it to a real number
  // in full international format ("+216 71 000 000") and the contact page
  // renders it as a tel: link and organizationSchema() starts emitting
  // `telephone`. Left null on purpose: a placeholder number on a luxury
  // concierge site is worse than no number.
  phone: null as string | null,
  emails: {
    hello: "hello@hightunis.com",
    concierge: "concierge@hightunis.com",
    partners: "partners@hightunis.com",
    press: "press@hightunis.com",
  },
  social: {
    instagram: "https://instagram.com/hightunis",
    tiktok: "https://tiktok.com/@hightunis",
    linkedin: "https://linkedin.com/company/hightunis",
  },
  // Our official profiles elsewhere, listed as `sameAs` in the TravelAgency
  // JSON-LD on every page (both languages), so search engines and AI
  // assistants can tie them to this site. Exact URLs as the owner gave them;
  // add one only once it answers 200. The footer and About links read
  // `social` above, not this list.
  profiles: [
    "https://www.crunchbase.com/organization/hightunis",
    "https://www.linkedin.com/company/hightunis",
    "https://www.facebook.com/Hightunis",
    "https://www.instagram.com/hightunis",
    "https://www.tiktok.com/@hightunis",
    "https://www.youtube.com/@HighTunis",
    "https://uk.trustpilot.com/review/hightunis.com",
  ],
} as const;
