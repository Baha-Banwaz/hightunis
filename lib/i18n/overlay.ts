// The French text of a stay, guide, estate or service laid over its English
// row (supabase-phase15-french.sql). A field with French shows it; a field
// without (not translated yet, or the SQL not run) shows the English, and the
// result says which parts are still English so the page can mark them
// lang="en" for screen readers and search engines.
//
// One exception: hand-written English SEO overrides (seo_title,
// seo_description) are never shown on a French page. Without a French one
// the French template is used instead, as English meta text on a French page
// would be wrong.
//
// Pure: no database here, so it is tested on its own.

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const list = (v: unknown): string[] | null =>
  Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" && x.trim()) ? (v as string[]) : null;
const faqList = (v: unknown): unknown[] | null => (Array.isArray(v) && v.length > 0 ? v : null);

/** The French columns of public.hotels, as the pages read them. */
export const HOTEL_FR_COLUMNS =
  "description_fr, facilities_fr, seo_title_fr, seo_description_fr, guide_best_for_fr, guide_body_fr, guide_good_to_know_fr, guide_faqs_fr";

export type HotelFrench = {
  description_fr?: string[] | null;
  facilities_fr?: string[] | null;
  seo_title_fr?: string | null;
  seo_description_fr?: string | null;
  guide_best_for_fr?: string | null;
  guide_body_fr?: string | null;
  guide_good_to_know_fr?: string[] | null;
  guide_faqs_fr?: unknown;
};

type StayText = {
  description: string[] | null;
  facilities: string[] | null;
  seo_title?: string | null;
  seo_description?: string | null;
  guide_best_for?: string | null;
  guide_body?: string | null;
  guide_good_to_know?: string[] | null;
  guide_faqs?: unknown;
};

/** The parts of a page that are still in English. */
export type StillEnglish<K extends string> = ReadonlySet<K>;

export function frenchStay<T extends StayText>(
  row: T,
  fr: HotelFrench | null,
): { row: T; english: StillEnglish<"description" | "facilities" | "guide"> } {
  const english = new Set<"description" | "facilities" | "guide">();
  const description = list(fr?.description_fr);
  if (!description && list(row.description)) english.add("description");
  // Facilities are translated as one list, in the English order; a list of
  // another length (the English changed since) is not trusted.
  const facilities = list(fr?.facilities_fr);
  const facilitiesOk = !!facilities && facilities.length === (row.facilities?.length ?? 0);
  if (!facilitiesOk && list(row.facilities)) english.add("facilities");
  const guideBody = text(fr?.guide_body_fr);
  if (!guideBody && text(row.guide_body)) english.add("guide");
  return {
    row: {
      ...row,
      description: description ?? row.description,
      facilities: facilitiesOk ? facilities : row.facilities,
      seo_title: text(fr?.seo_title_fr),
      seo_description: text(fr?.seo_description_fr),
      // The guide is one piece: all French, or all English.
      guide_best_for: guideBody ? text(fr?.guide_best_for_fr) : row.guide_best_for,
      guide_body: guideBody ?? row.guide_body,
      guide_good_to_know: guideBody ? list(fr?.guide_good_to_know_fr) : row.guide_good_to_know,
      guide_faqs: guideBody ? faqList(fr?.guide_faqs_fr) : row.guide_faqs,
    },
    english,
  };
}

/** The French columns of public.guides. */
export const GUIDE_FR_COLUMNS = "slug, title_fr, heading_fr, meta_description_fr, body_fr, faqs_fr";

export type GuideFrench = {
  title_fr?: string | null;
  heading_fr?: string | null;
  meta_description_fr?: string | null;
  body_fr?: string | null;
  faqs_fr?: unknown;
};

type GuideText = { title: string; heading: string; meta_description: string; body: string; faqs: unknown[] };

/**
 * A guide in French. The body decides: without a French body the whole guide
 * stays English (its title, h1 and FAQs describe that body).
 */
export function frenchGuide<T extends GuideText>(guide: T, fr: GuideFrench | null): { guide: T; english: boolean } {
  const body = text(fr?.body_fr);
  if (!body) return { guide, english: true };
  return {
    guide: {
      ...guide,
      title: text(fr?.title_fr) ?? guide.title,
      heading: text(fr?.heading_fr) ?? text(fr?.title_fr) ?? guide.heading,
      meta_description: text(fr?.meta_description_fr) ?? guide.meta_description,
      body,
      faqs: (faqList(fr?.faqs_fr) as T["faqs"] | null) ?? [],
    },
    english: false,
  };
}

/** A service (public.services) in French: title and description each fall back on their own. */
export function frenchService<T extends { title: string; description: string | null }>(
  service: T,
  fr: { title_fr?: string | null; description_fr?: string | null } | null,
): { service: T; english: StillEnglish<"title" | "description"> } {
  const english = new Set<"title" | "description">();
  const title = text(fr?.title_fr);
  const description = text(fr?.description_fr);
  if (!title) english.add("title");
  if (!description && text(service.description)) english.add("description");
  return { service: { ...service, title: title ?? service.title, description: description ?? service.description }, english };
}

/** An estate (public.properties) in French. */
export function frenchEstate<T extends { description: string; seo_title?: string | null; seo_description?: string | null }>(
  estate: T,
  fr: { description_fr?: string | null; seo_title_fr?: string | null; seo_description_fr?: string | null } | null,
): { estate: T; english: boolean } {
  const description = text(fr?.description_fr);
  return {
    estate: {
      ...estate,
      description: description ?? estate.description,
      seo_title: text(fr?.seo_title_fr),
      seo_description: text(fr?.seo_description_fr),
    },
    english: !description && !!text(estate.description),
  };
}
