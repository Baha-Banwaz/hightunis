// Seeds the approved write-ups (stay-guides-source.ts) into public.hotels:
// for the ten stays, each guide field and the meta description are written
// only where the row has nothing yet. Running it again changes nothing, and
// never undoes an edit made in the admin.
//
// Runs at the start of every hotel sync (the nightly cron and the admin's
// "Sync now"), which then rebuilds the stay pages and tells IndexNow about
// the ones it filled. Until supabase-phase13-stay-guides.sql has run, it
// does nothing.

import { supabaseAdmin } from "../supabase-admin.ts";
import { TOP10_WRITEUPS_MD } from "./stay-guides-source.ts";
import { GUIDE_SEO_DESCRIPTIONS, TOP10_GUIDE_SLUGS, guideSeedUpdate, parseGuides, type SeedRow } from "./stay-guides.ts";

export type GuideSeedResult = {
  /** Slugs whose row got at least one field. */
  filled: string[];
  /** Those of them shown on the site (in the feed, not hidden): the pages to tell IndexNow about. */
  shown: string[];
  /** Slugs with no row in public.hotels. */
  missing: string[];
  /** Set when nothing could run, e.g. the columns are not there yet. */
  skipped?: string;
};

const COLUMNS = "slug, in_feed, hidden, guide_best_for, guide_body, guide_good_to_know, guide_faqs, seo_description";

export async function seedStayGuides(): Promise<GuideSeedResult> {
  const guides = parseGuides(TOP10_WRITEUPS_MD);
  const slugs = [...TOP10_GUIDE_SLUGS];
  const { data, error } = await supabaseAdmin.from("hotels").select(COLUMNS).in("slug", slugs);
  if (error) {
    const skipped =
      error.code === "42703" ? "The guide columns are missing: run supabase-phase13-stay-guides.sql." : `Reading hotels: ${error.message}`;
    console.warn(`[guides] seed skipped. ${skipped}`);
    return { filled: [], shown: [], missing: [], skipped };
  }
  const rows = new Map(((data ?? []) as (SeedRow & { in_feed: boolean; hidden: boolean })[]).map((r) => [r.slug, r]));
  const filled: string[] = [];
  const shown: string[] = [];
  const missing: string[] = [];
  for (const slug of slugs) {
    const row = rows.get(slug);
    const guide = guides.get(slug);
    if (!row || !guide) {
      missing.push(slug);
      continue;
    }
    const update = guideSeedUpdate(row, guide, GUIDE_SEO_DESCRIPTIONS[slug]);
    if (!Object.keys(update).length) continue;
    const { error: saveError } = await supabaseAdmin.from("hotels").update(update).eq("slug", slug);
    if (saveError) {
      console.error(`[guides] ${slug}: ${saveError.message}`);
      continue;
    }
    filled.push(slug);
    if (row.in_feed && !row.hidden) shown.push(slug);
  }
  if (filled.length) console.log(`[guides] filled ${filled.length}: ${filled.join(", ")}`);
  if (missing.length) console.warn(`[guides] no stay with slug: ${missing.join(", ")}`);
  return { filled, shown, missing };
}
