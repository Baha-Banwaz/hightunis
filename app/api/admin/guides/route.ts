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
// guide pages, English and French, and tells IndexNow. The French text is
// edited through /api/admin/french.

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

/**
 * Each guide's French state (supabase-phase15-french.sql): its translation
 * status, and whether it has French text. Empty before that SQL has run.
 */
async function frenchStatuses(): Promise<Map<string, { fr_status: string | null; french: boolean }>> {
  const { data, error } = await supabaseAdmin.from("guides").select("slug, fr_status, body_fr");
  if (error) return new Map();
  return new Map(
    ((data ?? []) as { slug: string; fr_status: string | null; body_fr: string | null }[]).map((r) => [
      r.slug,
      { fr_status: r.fr_status, french: !!r.body_fr?.trim() },
    ]),
  );
}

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
  const fr = await frenchStatuses();
  return NextResponse.json({
    ready: true,
    seeded: seeded.inserted,
    guides: guides.map((g) => ({ ...g, fr_status: fr.get(g.slug)?.fr_status ?? null, fr_ready: fr.size > 0 })),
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
  const fr = await frenchStatuses();
  refreshGuidePages([slug], fr.get(slug)?.french ? [slug] : []);
  return NextResponse.json({ guide: { ...saved, fr_status: fr.get(slug)?.fr_status ?? null, fr_ready: fr.size > 0 } });
}
