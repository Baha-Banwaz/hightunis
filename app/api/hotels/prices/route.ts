import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { MAX_PRICE_IDS, cardStay, minRates, todayInTunis } from "@/lib/hotels/prices";
import { shownHotelIds } from "@/lib/hotels/shown";

// The "from €X / night" on the hotel cards: one request per page view, for
// every card on the page. Prices are for 2 adults, 1 night, two weeks out.

export const dynamic = "force-dynamic";

const MAX_PER_WINDOW = 30;
const WINDOW_MS = 60 * 1000;

export async function GET(req: Request) {
  const limit = rateLimit(`hotel-prices:${clientIp(req)}`, MAX_PER_WINDOW, WINDOW_MS);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const apiKey = process.env.LITEAPI_KEY;
  if (!apiKey) return NextResponse.json({ error: "Prices are unavailable" }, { status: 503 });

  const requested = (new URL(req.url).searchParams.get("ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[A-Za-z0-9_-]{1,40}$/.test(s));
  if (requested.length === 0 || requested.length > MAX_PRICE_IDS) {
    return NextResponse.json({ error: "Invalid hotels" }, { status: 400 });
  }

  try {
    const shown = await shownHotelIds();
    const ids = requested.filter((id) => shown.has(id));
    const stay = cardStay(todayInTunis());
    const prices = ids.length ? await minRates(ids, stay, { apiKey }) : {};
    return NextResponse.json(
      { checkin: stay.checkin, checkout: stay.checkout, prices },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[hotel-prices]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Prices are unavailable" }, { status: 502 });
  }
}
