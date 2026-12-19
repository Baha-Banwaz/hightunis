import { cookies } from "next/headers";
import { refreshStayPages } from "@/lib/page-refresh";
import { NextResponse, after } from "next/server";
import { notifyIndexNow, pageUrlsFor } from "@/lib/indexnow";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { adminHotelPatchSchema } from "@/lib/validation";
import { cardStay, liteapiMode, minRates, todayInTunis } from "@/lib/hotels/prices";
import { stayDescription, stayTitle, type SeoStay } from "@/lib/hotels/seo";

// The admin's Hotels page: every synced stay (shown, hidden, or no longer
// in Nuitee's list), and the featured / hidden / order / governorate / SEO /
// guide controls. Only those columns (governorate_override for the
// governorate) are ever written here; the rest belongs to the sync.

export const dynamic = "force-dynamic";

const COLUMNS =
  "id, liteapi_id, slug, name, kind, city, governorate, governorate_auto, governorate_override, destination_slug, stars, rating, review_count, photos, in_feed, featured, featured_order, hidden, updated_at, seo_title, seo_description, hotel_type_id, address, facilities, description";
/** Phase 13 (supabase-phase13-stay-guides.sql): read only once it has run. */
const GUIDE_COLUMNS = "guide_best_for, guide_body, guide_good_to_know, guide_faqs";

async function authorised() {
  return verifySessionToken((await cookies()).get(ADMIN_COOKIE)?.value);
}

/**
 * Which LiteAPI key the site runs on: from the key's prefix, and from
 * LiteAPI's own `sandbox` flag. Before this instance has seen an answer, one
 * price lookup (cached for the cards anyway) fills the flag.
 */
async function keyMode(rows: { liteapi_id?: string; in_feed?: boolean; hidden?: boolean; kind?: string }[]) {
  const apiKey = process.env.LITEAPI_KEY;
  const first = rows.find((r) => r.in_feed && !r.hidden && r.kind !== "home")?.liteapi_id;
  if (apiKey && first && liteapiMode(apiKey).lastResponseSandbox === null) {
    await minRates([first], cardStay(todayInTunis()), { apiKey }).catch(() => null);
  }
  return liteapiMode(apiKey);
}

export async function GET() {
  if (!(await authorised())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const read = (columns: string) =>
    supabaseAdmin
      .from("hotels")
      .select(columns)
      .order("featured", { ascending: false })
      .order("featured_order", { ascending: true, nullsFirst: false })
      .order("rating", { ascending: false, nullsFirst: false });
  // The French status (supabase-phase15-french.sql) for the FR chips; before
  // that SQL, the list without it, and before phase 13 without the guides
  // (the editor says why).
  let { data, error } = await read(`${COLUMNS}, ${GUIDE_COLUMNS}, fr_status`);
  if (error?.code === "42703") ({ data, error } = await read(`${COLUMNS}, ${GUIDE_COLUMNS}`));
  const guides = error?.code !== "42703";
  if (!guides) ({ data, error } = await read(COLUMNS));
  if (error) {
    console.error("[admin/hotels] read failed:", error.message);
    return NextResponse.json(
      { error: "Could not load the stays. Have supabase-phase10-hotels.sql, supabase-phase11-tunisia.sql and supabase-phase12-seo.sql been run?" },
      { status: 500 },
    );
  }
  const rows = (data ?? []) as unknown as (SeoStay & { updated_at: string; photos: string[] | null })[];
  // The sync stamps updated_at on every hotel it touches, and admin edits
  // don't, so the newest stamp is the last sync.
  const lastSync = rows.reduce<string | null>((max, r) => (!max || r.updated_at > max ? r.updated_at : max), null);
  return NextResponse.json({
    lastSync,
    guides,
    liteapi: await keyMode((data ?? []) as { liteapi_id?: string; in_feed?: boolean; hidden?: boolean; kind?: string }[]),
    // The texts the page generates, shown in the SEO editor as what an empty field means.
    hotels: rows.map((r) => {
      const auto = { ...r, seo_title: null, seo_description: null };
      const out: Record<string, unknown> = {
        ...r,
        photo: r.photos?.[0] ?? null,
        auto_title: stayTitle(auto),
        auto_description: stayDescription(auto),
      };
      // Only what the table shows goes to the browser.
      for (const key of ["photos", "address", "facilities", "description"]) delete out[key];
      return out;
    }),
  });
}

export async function PATCH(req: Request) {
  if (!(await authorised())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = adminHotelPatchSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const input = parsed.data;

  if ("order" in input) {
    for (const [i, id] of input.order.entries()) {
      const { error } = await supabaseAdmin.from("hotels").update({ featured_order: i + 1 }).eq("id", id).eq("featured", true);
      if (error) {
        console.error("[admin/hotels] reorder failed:", error.message);
        return NextResponse.json({ error: "Could not save the order." }, { status: 500 });
      }
    }
  } else if ("featured" in input) {
    let featured_order: number | null = null;
    if (input.featured) {
      // New features go to the end of the homepage's list.
      const { data } = await supabaseAdmin
        .from("hotels")
        .select("featured_order")
        .eq("featured", true)
        .order("featured_order", { ascending: false, nullsFirst: false })
        .limit(1);
      featured_order = ((data?.[0]?.featured_order as number | null) ?? 0) + 1;
    }
    const { error } = await supabaseAdmin.from("hotels").update({ featured: input.featured, featured_order }).eq("id", input.id);
    if (error) {
      console.error("[admin/hotels] feature failed:", error.message);
      return NextResponse.json({ error: "Could not save." }, { status: 500 });
    }
  } else if ("seo_title" in input) {
    const { error } = await supabaseAdmin
      .from("hotels")
      .update({ seo_title: input.seo_title, seo_description: input.seo_description })
      .eq("id", input.id);
    if (error) {
      console.error("[admin/hotels] seo failed:", error.message);
      return NextResponse.json({ error: "Could not save. Has supabase-phase12-seo.sql been run?" }, { status: 500 });
    }
  } else if ("guide_body" in input) {
    const { id, ...guide } = input;
    const { data, error } = await supabaseAdmin.from("hotels").update(guide).eq("id", id).select("slug, in_feed, hidden");
    if (error) {
      console.error("[admin/hotels] guide failed:", error.message);
      return NextResponse.json({ error: "Could not save. Has supabase-phase13-stay-guides.sql been run?" }, { status: 500 });
    }
    // The page's text changed: tell IndexNow after the response (production only).
    const urls = pageUrlsFor("hotels", (data ?? []).filter((r) => r.in_feed && !r.hidden));
    if (urls.length) after(() => notifyIndexNow(urls));
  } else if ("governorate" in input) {
    const { error } = await supabaseAdmin.from("hotels").update({ governorate_override: input.governorate }).eq("id", input.id);
    if (error) {
      console.error("[admin/hotels] governorate failed:", error.message);
      return NextResponse.json({ error: "Could not save." }, { status: 500 });
    }
  } else {
    const { data, error } = await supabaseAdmin
      .from("hotels")
      .update({ hidden: input.hidden })
      .eq("id", input.id)
      .select("slug, in_feed");
    if (error) {
      console.error("[admin/hotels] hide failed:", error.message);
      return NextResponse.json({ error: "Could not save." }, { status: 500 });
    }
    // Shown or hidden, the stay's page appeared or now answers 404: tell
    // IndexNow after the response (production only).
    const urls = pageUrlsFor("hotels", (data ?? []).filter((r) => r.in_feed));
    if (urls.length) after(() => notifyIndexNow(urls));
  }

  refreshStayPages();
  return NextResponse.json({ ok: true });
}
