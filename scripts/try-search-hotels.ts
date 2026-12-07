// Calls the planner's search_hotels code against the real LiteAPI, for
// Djerba, Mahdia and the Sahara, 60 days from today, 3 nights, 2 adults.
//
//   node --env-file=.env.local scripts/try-search-hotels.ts
//
// Needs LITEAPI_KEY (a sandbox key is fine). Prints the hotels the planner
// would offer, then the field names of the first raw hotel and rate, so the
// parser's field mapping in lib/planner/liteapi.ts can be checked against a
// real response. Reads nothing from Supabase and writes nothing anywhere.

import { searchHotels, buildRatesBody, parseMarginPercent, type HotelSearchParams } from "../lib/planner/liteapi.ts";
import { DESTINATION_SEED, findDestination } from "../lib/planner/destinations-seed.ts";

const apiKey = process.env.LITEAPI_KEY?.trim();
if (!apiKey) {
  console.error("LITEAPI_KEY is not set. Run with: node --env-file=.env.local scripts/try-search-hotels.ts");
  process.exit(1);
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const checkinDate = new Date();
checkinDate.setUTCDate(checkinDate.getUTCDate() + 60);
const checkoutDate = new Date(checkinDate);
checkoutDate.setUTCDate(checkoutDate.getUTCDate() + 3);
const checkin = isoDate(checkinDate);
const checkout = isoDate(checkoutDate);

const describeKeys = (label: string, value: unknown) => {
  if (value && typeof value === "object") console.log(`  ${label}:`, Object.keys(value as object).join(", "));
};

for (const slug of ["djerba", "mahdia", "sahara"]) {
  const destination = findDestination(DESTINATION_SEED, slug);
  if (!destination) throw new Error(`No seed destination ${slug}`);

  const params: HotelSearchParams = {
    destination,
    checkin,
    checkout,
    adults: 2,
    childrenAges: [],
    style: "any",
  };

  console.log(`\n=== ${destination.name}: ${checkin} to ${checkout}, 2 adults ===`);
  console.log("Request body:", JSON.stringify(buildRatesBody(params, parseMarginPercent(process.env.LITEAPI_MARGIN_PERCENT))));

  // Wrap fetch so the raw response can be inspected as well as parsed.
  let raw: unknown = null;
  const fetchImpl: typeof fetch = async (input, init) => {
    const res = await fetch(input, init);
    const text = await res.text();
    try {
      raw = JSON.parse(text);
    } catch {
      raw = text.slice(0, 500);
    }
    return new Response(text, { status: res.status, headers: res.headers });
  };

  const started = Date.now();
  try {
    const hotels = await searchHotels(params, {
      apiKey,
      fetchImpl,
      timeoutMs: 20000,
      bookingUrlTemplate: process.env.LITEAPI_WHITELABEL_URL?.trim() || undefined,
      marginPercent: parseMarginPercent(process.env.LITEAPI_MARGIN_PERCENT),
    });
    console.log(`${hotels.length} hotel(s) in ${Date.now() - started} ms`);
    for (const h of hotels) {
      console.log(
        `- ${h.name} | ${h.stars ?? "?"}★ | rating ${h.rating ?? "?"} (${h.reviews ?? 0}) | ${h.board ?? "board ?"} | ` +
          `${h.refundable ? "refundable" : "non-refundable"} | €${h.totalEur} + €${h.payLocallyEur} locally | ` +
          `${h.distanceKm ?? "?"} km | ${h.bookingUrl ?? "no booking link"}`,
      );
    }
  } catch (err) {
    console.error("Search failed:", err instanceof Error ? err.message : err);
  }

  // Field names only, never values, so nothing sensitive is printed.
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>;
    describeKeys("response", r);
    const data = Array.isArray(r.data) ? r.data : [];
    const first = data[0] as Record<string, unknown> | undefined;
    describeKeys("data[0]", first);
    const roomTypes = first && Array.isArray(first.roomTypes) ? first.roomTypes : [];
    const roomType = roomTypes[0] as Record<string, unknown> | undefined;
    describeKeys("data[0].roomTypes[0]", roomType);
    const rates = roomType && Array.isArray(roomType.rates) ? roomType.rates : [];
    describeKeys("data[0].roomTypes[0].rates[0]", rates[0]);
    const rate = rates[0] as Record<string, unknown> | undefined;
    describeKeys("…rates[0].retailRate", rate?.retailRate);
    describeKeys("…rates[0].cancellationPolicies", rate?.cancellationPolicies);
    const hotelsList = Array.isArray(r.hotels) ? r.hotels : [];
    describeKeys("hotels[0]", hotelsList[0]);
  } else if (raw) {
    console.log("  raw (not JSON):", raw);
  }
}
