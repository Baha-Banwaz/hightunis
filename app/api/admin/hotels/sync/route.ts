import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-session";
import { runHotelSync } from "@/lib/hotels/run-sync";
import { SyncAborted } from "@/lib/hotels/sync";

// "Sync now" in the admin's Hotels page.

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!(await verifySessionToken(token))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await runHotelSync());
  } catch (err) {
    const message = err instanceof SyncAborted ? err.message : "The sync failed. Please try again in a minute.";
    console.error("[admin] hotel sync failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
