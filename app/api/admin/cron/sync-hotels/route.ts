import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runHotelSync } from "@/lib/hotels/run-sync";
import { SyncAborted } from "@/lib/hotels/sync";

// Daily (vercel.json): brings the hotels on the site in line with Nuitee.
// Vercel sends CRON_SECRET as a bearer token; without it set, every request
// is refused, as for the other cron.

export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
    const result = await runHotelSync();
    console.log("[cron] hotels synced", { inFeed: result.inFeed, added: result.added.length, dropped: result.dropped.length, detailsFailed: result.detailsFailed.length });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof SyncAborted ? err.message : "The hotel sync failed.";
    console.error("[cron] hotel sync failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
