// Seeds the approved region guides (region-guides-source.ts) into
// public.guides: a guide's row is written only when there is none, so
// running it again changes nothing and never undoes an edit made in the
// admin.
//
// Runs at the start of every hotel sync (the nightly cron and "Sync now")
// and when the admin opens Guides. Whoever calls it rebuilds /guides and
// tells IndexNow about the new pages. Until supabase-phase14-guides.sql has
// run, it does nothing.

import { supabaseAdmin } from "../supabase-admin.ts";
import { REGION_GUIDES_MD } from "./region-guides-source.ts";
import { parseRegionGuides } from "./region-guides.ts";

export type RegionGuideSeedResult = {
  /** Slugs of the guides written now. */
  inserted: string[];
  /** Set when nothing could run, e.g. the table is not there yet. */
  skipped?: string;
};

export async function seedRegionGuides(): Promise<RegionGuideSeedResult> {
  const guides = parseRegionGuides(REGION_GUIDES_MD);
  const { data, error } = await supabaseAdmin.from("guides").select("slug");
  if (error) {
    const missing = error.code === "42P01" || error.code === "PGRST205";
    const skipped = missing ? "The guides table is missing: run supabase-phase14-guides.sql." : `Reading guides: ${error.message}`;
    console.warn(`[region-guides] seed skipped. ${skipped}`);
    return { inserted: [], skipped };
  }
  const have = new Set(((data ?? []) as { slug: string }[]).map((r) => r.slug));
  const rows = guides
    .filter((g) => !have.has(g.slug))
    .map((g) => ({
      slug: g.slug,
      title: g.title,
      heading: g.heading,
      meta_description: g.meta_description,
      body: g.body,
      faqs: g.faqs,
      published_at: g.published_at,
    }));
  if (!rows.length) return { inserted: [] };
  // A row written meanwhile by another run is left alone.
  const { data: written, error: saveError } = await supabaseAdmin
    .from("guides")
    .upsert(rows, { onConflict: "slug", ignoreDuplicates: true })
    .select("slug");
  if (saveError) {
    console.error(`[region-guides] seed failed: ${saveError.message}`);
    return { inserted: [], skipped: `Writing guides: ${saveError.message}` };
  }
  const inserted = ((written ?? []) as { slug: string }[]).map((r) => r.slug);
  if (inserted.length) console.log(`[region-guides] seeded ${inserted.length}: ${inserted.join(", ")}`);
  return { inserted };
}
