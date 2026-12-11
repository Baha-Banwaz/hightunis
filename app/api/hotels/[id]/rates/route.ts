import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { MAX_ADULTS, MAX_CHILDREN, checkStay, hotelRates, todayInTunis } from "@/lib/hotels/prices";
import { shownHotelIds } from "@/lib/hotels/shown";

// A hotel page's live offers for the dates and guests the guest picked, with
// the Book link to the white-label site.

export const dynamic = "force-dynamic";

const MAX_PER_WINDOW = 20;
const WINDOW_MS = 60 * 1000;

const bodySchema = z.object({
  checkin: z.string().max(10),
  checkout: z.string().max(10),
  adults: z.number().int().min(1).max(MAX_ADULTS),
  childrenAges: z.array(z.number().int().min(0).max(17)).max(MAX_CHILDREN).default([]),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const limit = rateLimit(`hotel-rates:${clientIp(req)}`, MAX_PER_WINDOW, WINDOW_MS);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many searches. Try again in a minute." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const apiKey = process.env.LITEAPI_KEY;
  if (!apiKey) return NextResponse.json({ error: "Live prices are unavailable right now." }, { status: 503 });

  const { id } = await ctx.params;
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const stay = parsed.data;
  const problem = checkStay(stay, todayInTunis());
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  try {
    if (!(await shownHotelIds()).has(id)) return NextResponse.json({ error: "Unknown hotel" }, { status: 404 });
    const rates = await hotelRates(id, stay, { apiKey, bookingUrlTemplate: process.env.LITEAPI_WHITELABEL_URL });
    return NextResponse.json(rates, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[hotel-rates]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Live prices are unavailable right now. Try again shortly." }, { status: 502 });
  }
}
