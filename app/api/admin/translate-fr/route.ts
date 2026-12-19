import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-session";
import { summaryLine } from "@/lib/i18n/translate";
import { TranslationUnavailable, runFrenchTranslationJob } from "@/lib/i18n/translate-job";
import { publishFrench } from "@/lib/i18n/translate-publish";

// "Translate to French" in Admin (Stays and Guides). One call translates
// for about two and a half minutes, three rows at a time, and answers with
// what it did and how many rows are left; the button calls again until none
// are. Rows that failed are sent back in `skip`, so one bad row can't stall
// the rest.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z
  .object({
    kinds: z.array(z.enum(["guide", "hotel", "estate", "service"])).min(1).max(4).optional(),
    skip: z.array(z.string().max(200)).max(1000).optional(),
    dryRun: z.boolean().optional(),
  })
  .strict();

export async function POST(req: Request) {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!(await verifySessionToken(token))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    const result = await runFrenchTranslationJob({ ...parsed.data, startWithinMs: 150_000, concurrency: 3 });
    if (!parsed.data.dryRun) {
      publishFrench(result);
      console.log(summaryLine(result));
    }
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof TranslationUnavailable) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error("[translate-fr] run failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "The translation run failed. Please try again in a minute." }, { status: 502 });
  }
}
