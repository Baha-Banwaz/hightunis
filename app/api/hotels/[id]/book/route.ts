import { NextResponse, type NextRequest } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { parseBookQuery } from "@/lib/hotels/book-link";
import { checkStay, checkoutUrlFor, freshOffers, pickOffer, todayInTunis } from "@/lib/hotels/prices";
import { bookingUrlFor } from "@/lib/planner/liteapi";

// The Book button for a hotel in a plan or on a hotel page. Asks Nuitee for a
// fresh offer for the room, board and cancellation terms that were priced and
// sends the guest to that room's checkout on the white-label site. When the
// room is gone, the search fails or the guest has clicked too often, the
// hotel's own page there, with the dates filled in, is the fallback.

export const dynamic = "force-dynamic";

const MAX_PER_WINDOW = 20;
const WINDOW_MS = 60 * 1000;
const HOTEL_ID = /^[A-Za-z0-9_-]{1,64}$/;

const go = (url: string) => NextResponse.redirect(url, { status: 303, headers: { "Cache-Control": "no-store" } });

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const template = process.env.LITEAPI_WHITELABEL_URL;
  const parsed = parseBookQuery(req.nextUrl.searchParams);
  if (!HOTEL_ID.test(id) || !parsed || !template) return new NextResponse("Not found", { status: 404 });
  const { stay, want } = parsed;
  const hotelPage = bookingUrlFor(template, id, stay);
  if (!hotelPage) return new NextResponse("Not found", { status: 404 });

  const apiKey = process.env.LITEAPI_KEY;
  const limit = rateLimit(`hotel-book:${clientIp(req)}`, MAX_PER_WINDOW, WINDOW_MS);
  // A stay that can't be searched still opens the hotel's page, where the
  // guest can change it.
  if (!apiKey || !limit.ok || checkStay(stay, todayInTunis())) return go(hotelPage);

  try {
    const offer = pickOffer(await freshOffers(id, stay, { apiKey }), want);
    const checkout = offer && checkoutUrlFor(template, offer.offerId);
    if (checkout) return go(checkout);
    console.info("[hotel-book] no matching offer; sent to the hotel page");
  } catch (err) {
    console.error("[hotel-book]", err instanceof Error ? err.message : err);
  }
  return go(hotelPage);
}
