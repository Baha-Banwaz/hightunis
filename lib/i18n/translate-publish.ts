// After a translation run: rebuild the pages that got French text, and tell
// IndexNow about them after the response (production only, as for every
// automatic ping).

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { INDEXNOW_HOST, notifyIndexNow } from "../indexnow.ts";
import { FR_GUIDE_PAGES, FR_STAY_PAGES, GUIDE_PAGES } from "../page-paths.ts";
import { frenchPageUrls, type RunResult } from "./translate.ts";

export function publishFrench(result: Pick<RunResult, "done">): void {
  const done = result.done;
  if (!done.length) return;
  if (done.some((d) => d.entity === "hotel" || d.entity === "estate")) {
    revalidatePath(FR_STAY_PAGES, "page");
    revalidatePath("/fr/listings");
    revalidatePath("/fr");
  }
  if (done.some((d) => d.entity === "guide")) {
    revalidatePath(FR_GUIDE_PAGES, "page");
    // The English guide now names its French version (hreflang).
    revalidatePath(GUIDE_PAGES, "page");
    revalidatePath("/fr/guides");
    revalidatePath("/guides");
    revalidatePath("/sitemap.xml");
  }
  if (done.some((d) => d.entity === "service")) revalidatePath("/fr/services");
  const urls = frenchPageUrls(done, `https://${INDEXNOW_HOST}`);
  if (urls.length) after(() => notifyIndexNow(urls));
}
