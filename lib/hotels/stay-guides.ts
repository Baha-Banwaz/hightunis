// "The HighTunis guide" on a stay's page: our own write-up (Best for, the
// text, Good to know, FAQs), kept in four columns of public.hotels
// (supabase-phase13-stay-guides.sql) and edited in the admin.
//
// Also the seed of the first ten from the approved write-ups
// (stay-guides-source.ts): which fields of a row it fills, never one already
// written, so running it again changes nothing and keeps the admin's edits.
//
// Pure: for the server, the admin's API and the tests.

import { slugify } from "./content.ts";

export type GuideFaq = { q: string; a: string };

/** The guide columns of public.hotels, as PostgREST returns them. */
export type GuideColumns = {
  guide_best_for?: string | null;
  guide_body?: string | null;
  guide_good_to_know?: string[] | null;
  /** jsonb: [{ q, a }] */
  guide_faqs?: unknown;
};

/** A guide as the page shows it, every text trimmed. Null: the stay has none. */
export type StayGuide = {
  bestFor: string;
  /** Markdown: paragraphs split by a blank line, "- " lists, **bold**, [links](https://...). */
  body: string;
  goodToKnow: string[];
  faqs: GuideFaq[];
};

const clean = (s: unknown): string => (typeof s === "string" ? s.replace(/\r\n?/g, "\n").trim() : "");

/** The FAQs from the jsonb column, keeping only complete pairs. */
export function guideFaqs(value: unknown): GuideFaq[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((f) => (f && typeof f === "object" ? { q: clean((f as GuideFaq).q), a: clean((f as GuideFaq).a) } : { q: "", a: "" }))
    .filter((f) => f.q && f.a);
}

/**
 * The guide the page shows, from a row: only when guide_body is written. The
 * page and its FAQPage JSON-LD both read this, so their texts are the same.
 */
export function stayGuide(row: GuideColumns): StayGuide | null {
  const body = clean(row.guide_body);
  if (!body) return null;
  return {
    bestFor: clean(row.guide_best_for),
    body,
    goodToKnow: (row.guide_good_to_know ?? []).map(clean).filter(Boolean),
    faqs: guideFaqs(row.guide_faqs),
  };
}

/**
 * The guide's FAQs as FAQPage structured data: the same texts the page shows
 * under "FAQs", word for word. Null when the guide has none.
 */
export function guideFaqJsonLd(faqs: GuideFaq[]) {
  if (!faqs.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

// ---------------------------------------------------------------------------
// The body's markdown, as blocks the page renders (no HTML is ever passed through)
// ---------------------------------------------------------------------------

export type GuideSpan = { text: string; bold?: boolean; href?: string };
export type GuideBlock = { type: "p"; spans: GuideSpan[] } | { type: "ul"; items: GuideSpan[][] } | { type: "h"; text: string };

/** **bold** and [text](https://... or /path); anything else stays as typed. */
export function guideSpans(text: string): GuideSpan[] {
  const spans: GuideSpan[] = [];
  // A path on the site starts with one "/" (never "//", which leaves the site).
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^\s)]+|\/(?!\/)[^\s)]*)\)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) spans.push({ text: text.slice(last, m.index) });
    if (m[1] !== undefined) spans.push({ text: m[1], bold: true });
    else spans.push({ text: m[2]!, href: m[3]! });
    last = m.index + m[0].length;
  }
  if (last < text.length) spans.push({ text: text.slice(last) });
  return spans;
}

/** Blocks split by blank lines: "## " or "### " a heading, lines of "- " a list, else a paragraph. */
export function guideBlocks(markdown: string): GuideBlock[] {
  const blocks: GuideBlock[] = [];
  for (const chunk of clean(markdown).split(/\n\s*\n/)) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const heading = lines.length === 1 ? /^#{2,3}\s+(.+)$/.exec(lines[0]!) : null;
    if (heading) blocks.push({ type: "h", text: heading[1]!.trim() });
    else if (lines.every((l) => /^[-*]\s+/.test(l))) blocks.push({ type: "ul", items: lines.map((l) => guideSpans(l.replace(/^[-*]\s+/, ""))) });
    else blocks.push({ type: "p", spans: guideSpans(lines.join(" ")) });
  }
  return blocks;
}

// ---------------------------------------------------------------------------
// The seed: the approved write-ups for ten stays
// ---------------------------------------------------------------------------

/** The ten stays with an approved write-up, by page slug, in the write-ups' order. */
export const TOP10_GUIDE_SLUGS = [
  "dar-el-jeld-hotel-and-spa",
  "the-residence-tunis",
  "four-seasons-hotel-tunis",
  "iberostar-selection-royal-el-mansour",
  "la-cigale-tabarka",
  "iberostar-waves-mehari-djerba",
  "royal-azur-thalassa",
  "dar-said",
  "dar-ben-gacem",
  "the-residence-douz",
] as const;

/**
 * Their meta descriptions (seo_description), written from each "Best for"
 * line and text, with no other facts: 140 to 160 characters.
 */
export const GUIDE_SEO_DESCRIPTIONS: Record<(typeof TOP10_GUIDE_SLUGS)[number], string> = {
  "dar-el-jeld-hotel-and-spa":
    "Dar El Jeld Hotel and Spa: 16 suites, a rooftop restaurant, a hammam and a spa in the Tunis medina, steps from the Kasbah. Book online or through our concierge.",
  "the-residence-tunis":
    "The Residence Tunis, Gammarth: a private beach, one of Tunisia's largest thalasso-spas and golf next door, near Carthage. Book online or through our concierge.",
  "four-seasons-hotel-tunis":
    "Four Seasons Hotel Tunis on Cap Gammarth: 203 rooms on its own white-sand beach, four restaurants, pools and a spa. Book online or through our concierge.",
  "iberostar-selection-royal-el-mansour":
    "Iberostar Selection Royal El Mansour: a five-star on Mahdia's long beach, with a thalasso centre and a kids' club. Book online or through our concierge.",
  "la-cigale-tabarka":
    "La Cigale Tabarka: a five-star steps from the beach in Tunisia's green north-west, with a thalasso spa and golf nearby. Book online or through our concierge.",
  "iberostar-waves-mehari-djerba":
    "Iberostar Waves Mehari Djerba: a relaxed beach hotel in Taguermess, with pools, a kids' club and all-inclusive rates. Book online or through our concierge.",
  "royal-azur-thalassa":
    "Royal Azur Thalassa: a beachfront five-star with a thalasso spa in the older part of Hammamet, close to the medina. Book online or through our concierge.",
  "dar-said":
    "Dar Said: a 19th-century house in Sidi Bou Said, now a 24-room hotel around four courtyards, with a pool in the garden. Book online or through our concierge.",
  "dar-ben-gacem":
    "Dar Ben Gacem: a 300-year-old house in the Tunis medina with seven rooms, a courtyard breakfast and a rooftop terrace. Book online or through our concierge.",
  "the-residence-douz":
    "The Residence Douz: about 50 rooms in an oasis at the gateway to the Sahara, with a spa and the first dunes minutes away. Book online or through our concierge.",
};

export type ParsedGuide = StayGuide & { slug: string; name: string };

/**
 * The numbered sections of the write-ups ("## 1. Dar El Jeld Hotel and Spa,
 * Tunis medina"), keyed by the slug of the stay's name. The other sections
 * are skipped. Every text is kept word for word.
 */
export function parseGuides(markdown: string): Map<string, ParsedGuide> {
  const out = new Map<string, ParsedGuide>();
  const sections = clean(markdown).split(/\n(?=## )/);
  for (const section of sections) {
    const head = /^## \d+\.\s+(.+)$/m.exec(section.split("\n")[0] ?? "");
    if (!head) continue;
    const name = head[1]!.split(", ")[0]!.trim();
    const lines = section.split("\n").slice(1);
    let part: "intro" | "body" | "know" | "faqs" = "intro";
    let bestFor = "";
    const body: string[] = [];
    const goodToKnow: string[] = [];
    const faqs: GuideFaq[] = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (line === "---") continue;
      const best = /^\*\*Best for:\*\*\s+(.+)$/.exec(line);
      if (best) {
        bestFor = best[1]!.trim();
        part = "body";
      } else if (line === "**Good to know**") part = "know";
      else if (line === "**FAQs**") part = "faqs";
      else if (part === "body") body.push(raw.trimEnd());
      else if (part === "know" && line.startsWith("- ")) goodToKnow.push(line.slice(2).trim());
      else if (part === "faqs") {
        const faq = /^- \*\*(.+?)\*\*\s+(.+)$/.exec(line);
        if (faq) faqs.push({ q: faq[1]!.trim(), a: faq[2]!.trim() });
      }
    }
    // Paragraphs keep their blank line between them.
    const text = body.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    const slug = slugify(name);
    out.set(slug, { slug, name, bestFor, body: text, goodToKnow, faqs });
  }
  return out;
}

/** What a row needs from the seed. */
export type SeedRow = GuideColumns & { slug: string; seo_description?: string | null };

/** The columns the seed writes for a row: only those still empty. */
export type GuideUpdate = Partial<{
  guide_best_for: string;
  guide_body: string;
  guide_good_to_know: string[];
  guide_faqs: GuideFaq[];
  seo_description: string;
}>;

/**
 * What the seed writes on one row: each guide field and the meta
 * description, only where the row has nothing yet. Empty when the row is
 * already done (or edited in the admin since), so re-running is harmless.
 */
export function guideSeedUpdate(row: SeedRow, guide: StayGuide, seoDescription: string | undefined): GuideUpdate {
  const update: GuideUpdate = {};
  if (!clean(row.guide_best_for) && guide.bestFor) update.guide_best_for = guide.bestFor;
  if (!clean(row.guide_body) && guide.body) update.guide_body = guide.body;
  if (!(row.guide_good_to_know ?? []).some((s) => clean(s)) && guide.goodToKnow.length) update.guide_good_to_know = guide.goodToKnow;
  if (!guideFaqs(row.guide_faqs).length && guide.faqs.length) update.guide_faqs = guide.faqs;
  if (!clean(row.seo_description) && seoDescription) update.seo_description = seoDescription;
  return update;
}
