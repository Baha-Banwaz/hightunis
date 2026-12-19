import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { summaryLine } from "@/lib/i18n/translate";
import { TranslationUnavailable, runFrenchTranslationJob } from "@/lib/i18n/translate-job";
import { publishFrench } from "@/lib/i18n/translate-publish";

// Daily (vercel.json), after the hotel sync: translates into French what is
// new or changed since the last run (a stay that joined the list, a
// description Nuitee rewrote). Rows a person reviewed are never overwritten;
// if their English changed they are marked stale. What doesn't fit in one
// run is left for the next. Vercel sends CRON_SECRET as a bearer token;
// without it set, every request is refused, as for the other crons.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[cron] CRON_SECRET is not set - refusing every request");
    return false;
  }
  const provided = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result = await runFrenchTranslationJob({ startWithinMs: 200_000, concurrency: 3 });
    publishFrench(result);
    console.log(summaryLine(result));
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof TranslationUnavailable) {
      console.warn("[translate-fr] cron skipped:", err.message);
      return NextResponse.json({ skipped: err.message });
    }
    console.error("[translate-fr] cron failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "The translation run failed." }, { status: 502 });
  }
}
