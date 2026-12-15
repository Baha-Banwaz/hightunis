// After the guides change: rebuild their pages (and the sitemap and
// /listings, which link them), and tell IndexNow after the response
// (production only).

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { INDEXNOW_HOST, notifyIndexNow } from "../indexnow.ts";
import { GUIDE_PAGES } from "../page-paths.ts";
import { guidePageUrls } from "./region-guides.ts";
import { seedRegionGuides, type RegionGuideSeedResult } from "./seed.ts";

const SITE = `https://${INDEXNOW_HOST}`;

export function refreshGuidePages(changedSlugs: readonly string[]): void {
  revalidatePath("/guides");
  revalidatePath(GUIDE_PAGES, "page");
  revalidatePath("/listings");
  revalidatePath("/sitemap.xml");
  const urls = guidePageUrls(SITE, changedSlugs);
  if (urls.length) after(() => notifyIndexNow(urls));
}

/** Seeds the approved guides where missing; new ones are published and sent to IndexNow. */
export async function seedAndPublishGuides(): Promise<RegionGuideSeedResult> {
  const result = await seedRegionGuides().catch(
    (err): RegionGuideSeedResult => ({ inserted: [], skipped: err instanceof Error ? err.message : String(err) }),
  );
  if (result.inserted.length) refreshGuidePages(result.inserted);
  return result;
}
