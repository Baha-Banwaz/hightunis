// The sync as the cron and the admin run it: the approved stay guides and
// region guides, our destinations, the real store, then every page that
// shows hotels is rebuilt.

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyIndexNow, pageUrlsFor } from "../indexnow.ts";
import { STAY_PAGES } from "../page-paths.ts";
import { loadDestinations } from "../planner/data.ts";
import { seedAndPublishGuides } from "../guides/publish.ts";
import type { RegionGuideSeedResult } from "../guides/seed.ts";
import { seedStayGuides, type GuideSeedResult } from "./stay-guides-seed.ts";
import { supabaseHotelStore } from "./store.ts";
import { syncHotels, type SyncResult } from "./sync.ts";

export async function runHotelSync(): Promise<SyncResult & { guides: GuideSeedResult; regionGuides: RegionGuideSeedResult }> {
  const apiKey = process.env.LITEAPI_KEY;
  if (!apiKey) throw new Error("LITEAPI_KEY is not set.");
  // The approved write-ups first: a few rows, and independent of Nuitee.
  // Fills only what is still empty, so every later run is a no-op.
  const guides = await seedStayGuides().catch(
    (err): GuideSeedResult => ({ filled: [], shown: [], missing: [], skipped: err instanceof Error ? err.message : String(err) }),
  );
  // The approved region guides (/guides), where their rows are missing.
  const regionGuides = await seedAndPublishGuides();
  let result: SyncResult | undefined;
  try {
    result = await syncHotels(await loadDestinations(), supabaseHotelStore, { apiKey });
  } finally {
    // Also when Nuitee failed: the guides written above must reach the pages.
    revalidatePath("/");
    revalidatePath("/listings");
    revalidatePath(STAY_PAGES, "page");
    revalidatePath("/sitemap.xml");
    // New stays have new pages, and seeded stays new text: tell IndexNow
    // after the response (production only). Runs from the cron and the
    // admin's Sync now, both route handlers.
    const slugs = [...new Set([...(result?.addedSlugs ?? []), ...guides.shown])];
    const urls = pageUrlsFor("hotels", slugs.map((slug) => ({ slug })));
    if (urls.length) after(() => notifyIndexNow(urls));
  }
  return { ...result, guides, regionGuides };
}
