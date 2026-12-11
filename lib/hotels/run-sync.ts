// The sync as the cron and the admin run it: our destinations, the real
// store, then every page that shows hotels is rebuilt.

import { revalidatePath } from "next/cache";
import { loadDestinations } from "../planner/data.ts";
import { supabaseHotelStore } from "./store.ts";
import { syncHotels, type SyncResult } from "./sync.ts";

export async function runHotelSync(): Promise<SyncResult> {
  const apiKey = process.env.LITEAPI_KEY;
  if (!apiKey) throw new Error("LITEAPI_KEY is not set.");
  const result = await syncHotels(await loadDestinations(), supabaseHotelStore, { apiKey });
  revalidatePath("/");
  revalidatePath("/listings");
  revalidatePath("/listings/[id]", "page");
  revalidatePath("/sitemap.xml");
  return result;
}
