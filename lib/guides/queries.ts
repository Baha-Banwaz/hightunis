// Public reads of the region guides (public.guides, anon key). A guide's row
// wins; until the table exists (supabase-phase14-guides.sql) or the seed has
// written the row, the approved text from the code is shown, so the pages
// never depend on the order of deploy, SQL and seed.

import { cache } from "react";
import type { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { frenchColumnsMissing, logQueryError } from "@/lib/query-log";
import { GUIDE_FR_COLUMNS, frenchGuide, type GuideFrench } from "@/lib/i18n/overlay";
import type { Locale } from "@/lib/i18n/locales";
import { REGION_GUIDES_MD } from "./region-guides-source";
import { REGION_GUIDE_SLUGS, parseRegionGuides, regionGuideFromRow, type RegionGuide } from "./region-guides";

export const GUIDE_COLUMNS = "slug, title, heading, meta_description, body, faqs, published_at, updated_at";

/** The approved guides, from the code. */
export const approvedGuides = (): RegionGuide[] => parseRegionGuides(REGION_GUIDES_MD);

/** The table isn't there yet: no error worth logging, the approved text stands in. */
const tableMissing = (error: PostgrestError | null) => error?.code === "42P01" || error?.code === "PGRST205";

/** Every guide: the table's rows over the approved ones, in /guides order. */
export const listGuides = cache(async (): Promise<RegionGuide[]> => {
  const { data, error } = await supabase.from("guides").select(GUIDE_COLUMNS);
  if (!tableMissing(error)) logQueryError("guides", error);
  const rows = new Map(
    ((data ?? []) as Record<string, unknown>[]).map(regionGuideFromRow).filter((g): g is RegionGuide => !!g).map((g) => [g.slug, g]),
  );
  const order = (slug: string) => {
    const i = (REGION_GUIDE_SLUGS as readonly string[]).indexOf(slug);
    return i < 0 ? REGION_GUIDE_SLUGS.length : i;
  };
  const approved = approvedGuides().map((g) => rows.get(g.slug) ?? g);
  const extra = [...rows.values()].filter((g) => !approved.some((a) => a.slug === g.slug));
  return [...approved, ...extra].sort((a, b) => order(a.slug) - order(b.slug));
});

/** One guide by slug, or null. */
export const getGuide = cache(async (slug: string): Promise<RegionGuide | null> => {
  return (await listGuides()).find((g) => g.slug === slug) ?? null;
});

/**
 * The guides' French text by slug (supabase-phase15-french.sql), for /fr/guides.
 * Empty until that SQL has run and a guide is translated: the French pages
 * then show the English guide.
 */
export const listGuidesFrench = cache(async (): Promise<Map<string, GuideFrench>> => {
  const { data, error } = await supabase.from("guides").select(GUIDE_FR_COLUMNS);
  if (frenchColumnsMissing(error)) return new Map();
  logQueryError("guides (French)", error);
  return new Map(((data ?? []) as (GuideFrench & { slug: string })[]).map((row) => [row.slug, row]));
});

/**
 * A guide as a page in this language shows it: in French, the French text
 * when the guide has a French body, else the English guide (english: true).
 */
export const getGuideIn = cache(async (locale: Locale, slug: string): Promise<{ guide: RegionGuide; english: boolean } | null> => {
  const guide = await getGuide(slug);
  if (!guide || locale === "en") return guide ? { guide, english: false } : null;
  return frenchGuide(guide, (await listGuidesFrench()).get(slug) ?? null);
});

/** Whether a guide has its French text yet, so its English page can name the French one (hreflang). */
export async function hasFrenchGuide(slug: string): Promise<boolean> {
  const fr = await getGuideIn("fr", slug);
  return !!fr && !fr.english;
}
