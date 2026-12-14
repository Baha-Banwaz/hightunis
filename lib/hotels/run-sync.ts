// The sync as the cron and the admin run it: our destinations, the real
// store, then every page that shows hotels is rebuilt.

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyIndexNow, pageUrlsFor } from "../indexnow.ts";
import { STAY_PAGES } from "../page-paths.ts";
import { loadDestinations } from "../planner/data.ts";
import { supabaseHotelStore } from "./store.ts";
import { syncHotels, type SyncResult } from "./sync.ts";

export async function runHotelSync(): Promise<SyncResult> {
  const apiKey = process.env.LITEAPI_KEY;
  if (!apiKey) throw new Error("LITEAPI_KEY is not set.");
  const result = await syncHotels(await loadDestinations(), supabaseHotelStore, { apiKey });
  revalidatePath("/");
  revalidatePath("/listings");
  revalidatePath(STAY_PAGES, "page");
  revalidatePath("/sitemap.xml");
  // New stays have new pages: tell IndexNow after the response (production
  // only). Runs from the cron and the admin's Sync now, both route handlers.
  const urls = pageUrlsFor("hotels", result.addedSlugs.map((slug) => ({ slug })));
  if (urls.length) after(() => notifyIndexNow(urls));
  return result;
}
