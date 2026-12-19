// After the guides change: rebuild their pages in both languages (and the
// sitemap and the stay lists, which link them), and tell IndexNow after the response
// (production only).

import { after } from "next/server";
import { INDEXNOW_HOST, notifyIndexNow } from "../indexnow.ts";
import { refreshGuidePagesBoth } from "../page-refresh.ts";
import { guidePageUrls } from "./region-guides.ts";
import { seedRegionGuides, type RegionGuideSeedResult } from "./seed.ts";

const SITE = `https://${INDEXNOW_HOST}`;

/**
 * frenchSlugs: the changed guides that have their French text, whose French
 * pages are indexed and so worth telling IndexNow about.
 */
export function refreshGuidePages(changedSlugs: readonly string[], frenchSlugs: readonly string[] = []): void {
  refreshGuidePagesBoth();
  const urls = guidePageUrls(SITE, changedSlugs, frenchSlugs);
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
