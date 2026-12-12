// The Nuitee ids of the stays the site prices: shown (in the feed, not
// hidden) and bookable, so not villas and homes, which are on request.
//
// The public price routes only answer for these, so they can't be used to
// search arbitrary Nuitee hotels on HighTunis's key. Read with the anon
// client, so RLS (in_feed and not hidden) decides; cached for five minutes.

import { supabase } from "@/lib/supabase";
import { TtlCache } from "@/lib/planner/ttl-cache";

const cache = new TtlCache<Set<string>>(5 * 60 * 1000, 1);

export async function shownHotelIds(): Promise<Set<string>> {
  const hit = cache.get("ids");
  if (hit) return hit;
  const { data, error } = await supabase.from("hotels").select("liteapi_id").neq("kind", "home");
  if (error) throw new Error(`hotels query failed: ${error.message}`);
  const ids = new Set((data ?? []).map((r) => r.liteapi_id as string));
  cache.set("ids", ids);
  return ids;
}
