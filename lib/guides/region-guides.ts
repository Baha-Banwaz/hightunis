// Region guides ("Where to stay in Tunis", "Where to stay in Djerba"): the
// pages under /guides. Each is kept in public.guides (supabase-phase14-guides.sql)
// and edited in the admin; the approved write-ups (region-guides-source.ts)
// seed the table and stand in for a row that isn't there yet.
//
// This module is pure, for the pages, the admin, the seed and the tests:
// reading the approved file, the body's markdown as blocks, the stays a guide
// links to, its structured data, and which stays and /listings regions each
// guide is for.

import { slugify } from "../hotels/content.ts";
import { knownDestination } from "../hotels/destination-names.ts";
import { guideFaqs, guideSpans, type GuideFaq, type GuideSpan } from "../hotels/stay-guides.ts";
import { guideSlugFr, type Locale } from "../i18n/locales.ts";
import { GUIDES_TEXT } from "../i18n/text/guides.ts";

export type { GuideFaq, GuideSpan };

export type RegionGuide = {
  slug: string;
  /** The page's <title>, as approved ("... | HighTunis"). */
  title: string;
  /** The h1 and the Article headline. */
  heading: string;
  meta_description: string;
  /** Markdown: "## " sections, "| " tables, "- " lists, **bold**, [links](...). */
  body: string;
  faqs: GuideFaq[];
  /** yyyy-mm-dd */
  published_at: string;
  /** ISO time of the last edit; the publication day until the first. */
  updated_at: string;
};

/** The guides there are, in the order /guides lists them. */
export const REGION_GUIDE_SLUGS = ["where-to-stay-in-tunis", "where-to-stay-in-djerba"] as const;
export type RegionGuideSlug = (typeof REGION_GUIDE_SLUGS)[number];

/** The day the approved write-ups are dated. */
export const REGION_GUIDES_PUBLISHED = "2026-12-15";

const clean = (s: unknown): string => (typeof s === "string" ? s.replace(/\r\n?/g, "\n").trim() : "");

/**
 * "# Guide 1: ..." and "# Guide 2: ..." of the approved file, word for word.
 * The heading's part before the first ": " gives the slug ("Where to stay in
 * Tunis" → where-to-stay-in-tunis). Every other section is skipped.
 */
export function parseRegionGuides(markdown: string): RegionGuide[] {
  const guides: RegionGuide[] = [];
  for (const section of clean(markdown).split(/\n(?=# )/)) {
    const lines = section.split("\n");
    const head = /^# Guide \d+:\s+(.+)$/.exec(lines[0] ?? "");
    if (!head) continue;
    const heading = head[1]!.trim();
    let title = "";
    let meta = "";
    const body: string[] = [];
    const faqs: GuideFaq[] = [];
    let part: "head" | "body" | "faqs" = "head";
    for (const raw of lines.slice(1)) {
      const line = raw.trim();
      const t = /^\*\*Page title:\*\*\s+(.+)$/.exec(line);
      const m = /^\*\*Meta description:\*\*\s+(.+)$/.exec(line);
      if (part === "head" && t) title = t[1]!.trim();
      else if (part === "head" && m) meta = m[1]!.trim();
      else if (line === "## FAQs") part = "faqs";
      else if (part === "head" && line.startsWith("## ")) {
        part = "body";
        body.push(raw.trimEnd());
      } else if (part === "body") body.push(raw.trimEnd());
      else if (part === "faqs") {
        const faq = /^- \*\*(.+?)\*\*\s+(.+)$/.exec(line);
        if (faq) faqs.push({ q: faq[1]!.trim(), a: faq[2]!.trim() });
      }
    }
    // The section ends at the "---" before the next one.
    const text = body.join("\n").replace(/\n---\s*$/, "").replace(/\n{3,}/g, "\n\n").trim();
    guides.push({
      slug: slugify(heading.split(": ")[0]!),
      title,
      heading,
      meta_description: meta,
      body: text,
      faqs,
      published_at: REGION_GUIDES_PUBLISHED,
      updated_at: `${REGION_GUIDES_PUBLISHED}T00:00:00.000Z`,
    });
  }
  return guides;
}

/** A row of public.guides as the pages need it, texts trimmed and FAQs complete. */
export function regionGuideFromRow(row: Record<string, unknown>): RegionGuide | null {
  const slug = clean(row.slug);
  const body = clean(row.body);
  if (!slug || !body) return null;
  const published = clean(row.published_at) || REGION_GUIDES_PUBLISHED;
  return {
    slug,
    title: clean(row.title),
    heading: clean(row.heading) || clean(row.title),
    meta_description: clean(row.meta_description),
    body,
    faqs: guideFaqs(row.faqs),
    published_at: published.slice(0, 10),
    updated_at: clean(row.updated_at) || `${published.slice(0, 10)}T00:00:00.000Z`,
  };
}

// ---------------------------------------------------------------------------
// The body's markdown, as blocks the page renders (no HTML is passed through)
// ---------------------------------------------------------------------------

export type GuideBodyBlock =
  | { type: "h2"; text: string; id: string }
  | { type: "h3"; text: string }
  | { type: "p"; spans: GuideSpan[] }
  | { type: "ul"; items: GuideSpan[][] }
  | { type: "table"; head: GuideSpan[][]; rows: GuideSpan[][][] };

const SITE = /^https:\/\/(?:www\.)?hightunis\.com(?=\/|$)/;

/** A link to our own site as a path ("/listings/dar-said"); anything else as written. */
export function localHref(href: string): string {
  return SITE.test(href) ? href.replace(SITE, "") || "/" : href;
}

/** Spans with links to our own site made relative, so they stay on the site. */
function spans(text: string): GuideSpan[] {
  return guideSpans(text).map((s) => (s.href ? { ...s, href: localHref(s.href) } : s));
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

/**
 * Blocks split by blank lines: "## " a section (with an id for links), "### "
 * or a line that is all **bold** a sub-heading ("**Where to stay**"), "| "
 * lines a table, "- " lines a list, anything else a paragraph.
 */
export function guideBodyBlocks(markdown: string): GuideBodyBlock[] {
  const blocks: GuideBodyBlock[] = [];
  for (const chunk of clean(markdown).split(/\n\s*\n/)) {
    const lines = chunk
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && l !== "---");
    if (!lines.length) continue;
    const one = lines.length === 1 ? lines[0]! : null;
    const h2 = one && /^##\s+(.+)$/.exec(one);
    const h3 = one && (/^###\s+(.+)$/.exec(one) ?? /^\*\*([^*]+)\*\*$/.exec(one));
    if (h2) blocks.push({ type: "h2", text: h2[1]!.trim(), id: slugify(h2[1]!) });
    else if (h3) blocks.push({ type: "h3", text: h3[1]!.trim() });
    else if (lines.length >= 2 && lines.every((l) => l.startsWith("|")) && /^\|?\s*:?-{3,}/.test(lines[1]!)) {
      blocks.push({
        type: "table",
        head: cells(lines[0]!).map(spans),
        rows: lines.slice(2).map((l) => cells(l).map(spans)),
      });
    } else if (lines.every((l) => /^[-*]\s+/.test(l))) blocks.push({ type: "ul", items: lines.map((l) => spans(l.replace(/^[-*]\s+/, ""))) });
    else blocks.push({ type: "p", spans: spans(lines.join(" ")) });
  }
  return blocks;
}

export type StayLink = { slug: string; name: string };

/**
 * The stay pages these spans link to (/listings/<slug>, or /fr/listings/<slug>
 * in a French body), in order, each once.
 */
export function stayLinksIn(spanLists: GuideSpan[][]): StayLink[] {
  const out: StayLink[] = [];
  for (const list of spanLists) {
    for (const s of list) {
      const m = s.href && /^(?:\/fr)?\/listings\/([a-z0-9-]+)\/?$/.exec(s.href);
      if (m && !out.some((l) => l.slug === m[1])) out.push({ slug: m[1]!, name: s.text });
    }
  }
  return out;
}

/** Every stay a guide's body links to, in order, each once. */
export function guideStayLinks(markdown: string): StayLink[] {
  return stayLinksIn(
    guideBodyBlocks(markdown).flatMap((b) =>
      b.type === "p" ? [b.spans] : b.type === "ul" ? b.items : b.type === "table" ? [...b.head, ...b.rows.flat()] : [],
    ),
  );
}

// ---------------------------------------------------------------------------
// Structured data
// ---------------------------------------------------------------------------

export const guideUrl = (siteUrl: string, slug: string, locale: Locale = "en") =>
  locale === "fr" ? `${siteUrl}/fr/guides/${guideSlugFr(slug)}` : `${siteUrl}/guides/${slug}`;

/**
 * The pages a new or edited guide changes, for IndexNow: /guides, the
 * guides themselves, and /listings (which links the guide for its region).
 * Those of them with French text (frenchSlugs) add their French pages and
 * /fr/guides; a French page still showing the English is not indexed, so it
 * is left out.
 */
export function guidePageUrls(siteUrl: string, slugs: readonly string[], frenchSlugs: readonly string[] = []): string[] {
  if (!slugs.length) return [];
  const french = slugs.filter((s) => frenchSlugs.includes(s));
  return [
    `${siteUrl}/guides`,
    ...slugs.map((s) => guideUrl(siteUrl, s)),
    `${siteUrl}/listings`,
    ...(french.length ? [`${siteUrl}/fr/guides`, ...french.map((s) => guideUrl(siteUrl, s, "fr"))] : []),
  ];
}

/**
 * Article: no author (no person is named on the site); the publisher is the
 * business. A French guide (its text in French) adds inLanguage and the
 * English guide it translates; a French page still showing the English text
 * says nothing about its language.
 */
export function guideArticleJsonLd(guide: RegionGuide, siteUrl: string, locale: Locale = "en", inFrench = false) {
  const url = guideUrl(siteUrl, guide.slug, locale);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.heading,
    description: guide.meta_description,
    datePublished: guide.published_at,
    dateModified: guide.updated_at,
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    image: `${siteUrl}/og.jpg`,
    publisher: { "@id": `${siteUrl}/#business` },
    ...(locale === "fr" && inFrench
      ? { inLanguage: "fr", translationOfWork: { "@type": "Article", url: guideUrl(siteUrl, guide.slug), inLanguage: "en" } }
      : {}),
  };
}

/** The stays the guide recommends, as an ItemList of their pages (in the page's language). */
export function guideItemListJsonLd(guide: RegionGuide, siteUrl: string, locale: Locale = "en") {
  const stays = guideStayLinks(guide.body);
  if (!stays.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: GUIDES_TEXT[locale].staysIn(guide.heading),
    numberOfItems: stays.length,
    itemListElement: stays.map((s, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${siteUrl}${locale === "fr" ? "/fr" : ""}/listings/${s.slug}`,
      name: s.name,
    })),
  };
}

// ---------------------------------------------------------------------------
// Which guide belongs to which stays and /listings region
// ---------------------------------------------------------------------------

/** The place a guide is about, as its links say it ("New to Tunis?"). */
export const GUIDE_PLACES: Record<RegionGuideSlug, string> = {
  "where-to-stay-in-tunis": "Tunis",
  "where-to-stay-in-djerba": "Djerba",
};

/** The /listings region (a governorate's slug) each guide is about. */
export const GUIDE_REGIONS: Record<RegionGuideSlug, string> = {
  "where-to-stay-in-tunis": "tunis",
  "where-to-stay-in-djerba": "medenine",
};

/**
 * The guide for a /listings region: Tunis for the Tunis governorate, Djerba
 * for "Djerba & Médenine". Null for the others.
 */
export function guideForRegion(governorate: string | null | undefined): RegionGuideSlug | null {
  return REGION_GUIDE_SLUGS.find((slug) => GUIDE_REGIONS[slug] === governorate) ?? null;
}

/**
 * The guide for a stay: Tunis for the Tunis governorate (the medina, Sidi
 * Bou Said, La Marsa, Gammarth, Carthage), Djerba only for stays on the
 * island (not Zarzis or the rest of Médenine on the mainland).
 */
export function guideForStay(city: string | null | undefined, governorate: string | null | undefined): RegionGuideSlug | null {
  if (governorate === "tunis") return "where-to-stay-in-tunis";
  if (governorate === "medenine" && knownDestination(city, governorate)?.destination.name === "Djerba") return "where-to-stay-in-djerba";
  return null;
}
