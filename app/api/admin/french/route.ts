import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-session";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { adminFrenchQuerySchema, adminFrenchSchema } from "@/lib/validation";
import { EDITOR_COLUMNS, EDITOR_TABLES, editorDoc, englishHash, frenchSaveProblem, isPublic } from "@/lib/i18n/french-editor";
import { publishFrench } from "@/lib/i18n/translate-publish";
import type { DoneRow, Entity } from "@/lib/i18n/translate";

// The French editor in Admin: one stay, guide, estate or service, its French
// text beside the English. GET reads it; PATCH saves the French as
// "reviewed" (the translation job never overwrites it again), or asks for a
// fresh translation (the next run, from the button or the nightly job,
// replaces it). A save rebuilds the French pages and tells IndexNow.

export const dynamic = "force-dynamic";

const MISSING = "The French columns are missing: run supabase-phase15-french.sql in Supabase, then reload this page.";
const missing = (code: string | undefined) => code === "42703" || code === "42P01" || code === "PGRST204" || code === "PGRST205";

async function authorised() {
  return verifySessionToken((await cookies()).get(ADMIN_COOKIE)?.value);
}

type Row = Record<string, unknown>;

async function readRow(entity: Entity, key: string): Promise<{ row: Row | null; error: NextResponse | null }> {
  const { table, key: column } = EDITOR_TABLES[entity];
  const { data, error } = await supabaseAdmin.from(table).select(EDITOR_COLUMNS[entity]).eq(column, key).maybeSingle();
  if (error) {
    if (!missing(error.code)) console.error(`[admin/french] read ${table} failed:`, error.message);
    return {
      row: null,
      error: NextResponse.json({ error: missing(error.code) ? MISSING : "Could not load the French text." }, { status: missing(error.code) ? 409 : 500 }),
    };
  }
  if (!data) return { row: null, error: NextResponse.json({ error: "Not found." }, { status: 404 }) };
  return { row: data as unknown as Row, error: null };
}

export async function GET(req: Request) {
  if (!(await authorised())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const query = adminFrenchQuerySchema.safeParse({ entity: params.get("entity"), key: params.get("key") });
  if (!query.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { row, error } = await readRow(query.data.entity, query.data.key);
  if (error) return error;
  return NextResponse.json({ doc: editorDoc(query.data.entity, row!) });
}

export async function PATCH(req: Request) {
  if (!(await authorised())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = adminFrenchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  }
  const input = parsed.data;
  const { entity } = input;
  const { table, key: column } = EDITOR_TABLES[entity];
  const { row, error: readError } = await readRow(entity, input.key);
  if (readError) return readError;

  let update: Row;
  if (input.retranslate) {
    // No status and no fingerprint: the next run translates it as new. The
    // text stays on the page until then.
    update = { fr_status: null, fr_source_hash: null };
  } else {
    const french: Row = { ...input.french };
    const problem = frenchSaveProblem(entity, row!, french);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    update = {
      ...french,
      fr_status: "reviewed",
      // The English this French was checked against: when it changes, the
      // job marks the row "stale" for another look.
      fr_source_hash: englishHash(entity, row!),
      fr_translated_at: new Date().toISOString(),
    };
  }

  const { data, error } = await supabaseAdmin.from(table).update(update).eq(column, input.key).select(EDITOR_COLUMNS[entity]).maybeSingle();
  if (error) {
    console.error(`[admin/french] save ${table} failed:`, error.message);
    return NextResponse.json({ error: missing(error.code) ? MISSING : "Could not save the French text." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const saved = data as unknown as Row;

  if (!input.retranslate) {
    const done: DoneRow = {
      id: `${entity}:${input.key}`,
      entity,
      slug: typeof saved.slug === "string" ? saved.slug : null,
      label: String(saved.name ?? saved.title ?? saved.slug ?? ""),
    };
    publishFrench({ done: [done] }, isPublic(entity, saved) ? [done] : []);
  }
  return NextResponse.json({ doc: editorDoc(entity, saved) });
}
