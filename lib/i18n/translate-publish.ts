// After French text changes (a translation run, or a save in the French
// editor): rebuild the pages that show it, and tell IndexNow about them after
// the response (production only, as for every automatic ping).

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { INDEXNOW_HOST, notifyIndexNow } from "../indexnow.ts";
import { FR_GUIDE_PAGES, FR_STAY_PAGES, GUIDE_PAGES } from "../page-paths.ts";
import { frenchPageUrls, type DoneRow, type RunResult } from "./translate.ts";

/**
 * Rebuild the French pages of the rows written, and ping IndexNow for those
 * in `ping` (default: all of them). A hidden stay's page answers 404, so the
 * editor leaves it out of the ping.
 */
export function publishFrench(result: Pick<RunResult, "done">, ping: readonly DoneRow[] = result.done): void {
  const done = result.done;
  if (!done.length) return;
  if (done.some((d) => d.entity === "hotel" || d.entity === "estate")) {
    revalidatePath(FR_STAY_PAGES, "page");
    revalidatePath("/fr/listings");
    revalidatePath("/fr");
  }
  if (done.some((d) => d.entity === "guide")) {
    revalidatePath(FR_GUIDE_PAGES, "page");
    // The English guide names its French version (hreflang) once it has one.
    revalidatePath(GUIDE_PAGES, "page");
    revalidatePath("/fr/guides");
    revalidatePath("/guides");
    revalidatePath("/sitemap.xml");
  }
  if (done.some((d) => d.entity === "service")) revalidatePath("/fr/services");
  const urls = frenchPageUrls(ping, `https://${INDEXNOW_HOST}`);
  if (urls.length) after(() => notifyIndexNow(urls));
}
