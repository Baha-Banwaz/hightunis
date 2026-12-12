import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { INDEXNOW_MAX_URLS, submitToIndexNow } from "@/lib/indexnow";

// POST { "urls": ["https://www.hightunis.com/..."] } with the header
// x-indexnow-secret: <INDEXNOW_SECRET>. Called by a Supabase webhook / n8n
// when a listing or a post is created or updated. Without INDEXNOW_SECRET
// set, every request is refused.

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const bodySchema = z.object({
  urls: z.array(z.string().max(2048)).min(1).max(INDEXNOW_MAX_URLS),
});

function authorized(req: Request): boolean {
  const secret = process.env.INDEXNOW_SECRET;
  if (!secret) {
    console.error("[indexnow] INDEXNOW_SECRET is not set - refusing every request");
    return false;
  }
  const provided = Buffer.from(req.headers.get("x-indexnow-secret") ?? "");
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Send JSON: { \"urls\": string[] }" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: `Send { "urls": string[] } with 1 to ${INDEXNOW_MAX_URLS} URLs.` },
      { status: 400 },
    );
  }

  const result = await submitToIndexNow(parsed.data.urls);
  if (result.submitted === 0) {
    return NextResponse.json(
      { error: "No URL was an absolute https://www.hightunis.com URL.", rejected: result.rejected },
      { status: 422 },
    );
  }
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
