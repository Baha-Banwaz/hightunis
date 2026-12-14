// public.hotels through the service role, for the sync and the admin.

import { supabaseAdmin } from "../supabase-admin.ts";
import type { HotelStore, HotelUpsert, StoredHotel } from "./sync.ts";

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`${what}: ${error?.message ?? "unknown error"}`);
}

export const supabaseHotelStore: HotelStore = {
  async existing() {
    const { data, error } = await supabaseAdmin.from("hotels").select("liteapi_id, slug, synced_at, photos, in_feed, photo_captions");
    if (error) fail("Reading hotels", error);
    return (data ?? []) as StoredHotel[];
  },

  async estateSlugs() {
    const { data, error } = await supabaseAdmin.from("properties").select("slug");
    if (error) fail("Reading estates", error);
    return (data ?? []).map((r: { slug: string }) => r.slug);
  },

  async upsert(rows: HotelUpsert[]) {
    // One upsert per shape of row: PostgREST sends every column of the batch,
    // and a column missing from a row would be overwritten (description and
    // photos of a hotel whose details were not refreshed this time).
    const groups = new Map<string, HotelUpsert[]>();
    for (const row of rows) {
      const key = Object.keys(row).sort().join(",");
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    for (const group of groups.values()) {
      const { error } = await supabaseAdmin.from("hotels").upsert(group, { onConflict: "liteapi_id" });
      if (error) fail("Saving hotels", error);
    }
  },

  async markOutOfFeed(keep: string[]) {
    const { data, error } = await supabaseAdmin
      .from("hotels")
      .update({ in_feed: false, updated_at: new Date().toISOString() })
      .eq("in_feed", true)
      .not("liteapi_id", "in", `(${keep.map((id) => `"${id.replace(/"/g, "")}"`).join(",")})`)
      .select("name");
    if (error) fail("Updating hotels", error);
    return (data ?? []).map((r: { name: string }) => r.name);
  },
};
