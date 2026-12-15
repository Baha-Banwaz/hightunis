import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { adminRegionGuideSchema } from "@/lib/validation";
import { GUIDE_COLUMNS, approvedGuides } from "@/lib/guides/queries";
import { REGION_GUIDE_SLUGS, regionGuideFromRow, type RegionGuide } from "@/lib/guides/region-guides";
import { refreshGuidePages, seedAndPublishGuides } from "@/lib/guides/publish";

// The admin's Guides page: the guides under /guides, each edited as a whole
// (title, heading, meta description, text and FAQs). Opening the page also
// seeds a missing approved guide, as the sync does. Every save rebuilds the
// guide pages and tells IndexNow.

export const dynamic = "force-dynamic";

async function authorised() {
  return verifySessionToken((await cookies()).get(ADMIN_COOKIE)?.value);
}

const MISSING = "The guides table is missing: run supabase-phase14-guides.sql in Supabase, then reload this page.";
const tableMissing = (code: string | undefined) => code === "42P01" || code === "PGRST205";

const order = (slug: string) => {
  const i = (REGION_GUIDE_SLUGS as readonly string[]).indexOf(slug);
  return i < 0 ? REGION_GUIDE_SLUGS.length : i;
};

export async function GET() {
  if (!(await authorised())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const seeded = await seedAndPublishGuides();
  const { data, error } = await supabaseAdmin.from("guides").select(GUIDE_COLUMNS);
  if (error) {
    if (tableMissing(error.code)) {
      // Shown read-only: the site already serves this approved text.
      return NextResponse.json({ ready: false, message: MISSING, guides: approvedGuides() });
    }
    console.error("[admin/guides] read failed:", error.message);
    return NextResponse.json({ error: "Could not load the guides." }, { status: 500 });
  }
  const guides = ((data ?? []) as Record<string, unknown>[])
    .map(regionGuideFromRow)
    .filter((g): g is RegionGuide => !!g)
    .sort((a, b) => order(a.slug) - order(b.slug));
  return NextResponse.json({ ready: true, seeded: seeded.inserted, guides });
}

export async function PATCH(req: Request) {
  if (!(await authorised())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = adminRegionGuideSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  }
  const { slug, ...fields } = parsed.data;
  const { data, error } = await supabaseAdmin
    .from("guides")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("slug", slug)
    .select(GUIDE_COLUMNS);
  if (error) {
    console.error("[admin/guides] save failed:", error.message);
    return NextResponse.json({ error: tableMissing(error.code) ? MISSING : "Could not save the guide." }, { status: 500 });
  }
  const saved = regionGuideFromRow(((data ?? []) as Record<string, unknown>[])[0] ?? {});
  if (!saved) return NextResponse.json({ error: "No guide with that address." }, { status: 404 });
  refreshGuidePages([slug]);
  return NextResponse.json({ guide: saved });
}
