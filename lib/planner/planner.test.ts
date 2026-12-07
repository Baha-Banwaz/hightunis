import { test } from "node:test";
import assert from "node:assert/strict";
import { checkStayDates, haversineMeters, nextOccurrence, nightsBetween } from "./geo.ts";
import { TtlCache, stableKey } from "./ttl-cache.ts";
import { buildOccupancies, buildRatesBody, CHARACTER_HOTEL_TYPE_IDS, hotelRef, parseMarginPercent, parseRatesResponse, type HotelSearchParams } from "./liteapi.ts";
import { DESTINATION_SEED, findDestination } from "./destinations-seed.ts";
import { ledgerFromMessages, type HotelItem, type Ledger, type LedgerItem } from "./ledger.ts";
import { partnerStayItems, quoteTransfer } from "./pricing.ts";
import { addOnsText, planDraftSchema, planSummaryText, repricePlan } from "./plan.ts";
import { planEnquirySchema } from "../validation.ts";
import { parseViatorProducts } from "./experiences.ts";

const djerba = DESTINATION_SEED.find((d) => d.slug === "djerba")!;

// --- geo ----------------------------------------------------------------------

test("haversine: Djerba to Mahdia is about 200 km", () => {
  const d = haversineMeters(33.82, 10.95, 35.504, 11.062);
  assert.ok(d > 185_000 && d < 195_000, `got ${d}`);
});

test("nightsBetween and checkStayDates", () => {
  assert.equal(nightsBetween("2027-02-01", "2027-02-05"), 4);
  assert.equal(checkStayDates("2027-02-01", "2027-02-05", "2027-01-01"), null);
  assert.match(checkStayDates("2026-01-01", "2026-01-03", "2027-01-01")!, /past/);
  // "1 June" read as this year after June has passed: the error names next year's date.
  assert.match(checkStayDates("2026-06-01", "2026-06-08", "2026-12-07")!, /use 2027-06-01/);
  assert.equal(nextOccurrence("2026-06-01", "2026-12-07"), "2027-06-01");
  assert.equal(nextOccurrence("2026-12-20", "2026-12-07"), "2026-12-20");
  assert.equal(nextOccurrence("2024-02-29", "2026-12-07"), "2028-02-29", "leap day: the next year that has one");
  assert.match(checkStayDates("2027-02-05", "2027-02-05", "2027-01-01")!, /after/);
  assert.match(checkStayDates("2027-02-01", "2027-04-01", "2027-01-01")!, /at most/);
  assert.match(checkStayDates("2027-02-31x", "2027-03-01", "2027-01-01")!, /real dates/);
});

// --- cache ----------------------------------------------------------------------

test("TtlCache expires entries and stableKey ignores key order", () => {
  const cache = new TtlCache<number>(1000);
  cache.set("a", 1, 0);
  assert.equal(cache.get("a", 999), 1);
  assert.equal(cache.get("a", 1000), undefined);
  assert.equal(stableKey({ b: 1, a: { d: 2, c: 3 } }), stableKey({ a: { c: 3, d: 2 }, b: 1 }));
});

// --- LiteAPI ---------------------------------------------------------------------

const params: HotelSearchParams = {
  destination: djerba,
  checkin: "2027-03-01",
  checkout: "2027-03-04",
  adults: 2,
  childrenAges: [],
  style: "any",
};

test("a margin is sent only when one is configured", () => {
  assert.equal(buildRatesBody(params, 12).margin, 12);
  assert.equal(buildRatesBody(params, 0).margin, 0);
  assert.equal(parseMarginPercent(undefined), undefined);
  assert.equal(parseMarginPercent(" "), undefined);
  assert.equal(parseMarginPercent("15"), 15);
  assert.equal(parseMarginPercent("0"), 0);
  assert.equal(parseMarginPercent("ten"), undefined);
  assert.equal(parseMarginPercent("-5"), undefined);
});

test("buildRatesBody searches by coordinates, never by city", () => {
  const body = buildRatesBody({ ...params, style: "guesthouse_dar_villa", wishes: "quiet, near the beach" });
  assert.equal(body.latitude, 33.82);
  assert.equal(body.longitude, 10.95);
  assert.equal(body.radius, 30000);
  assert.equal(body.cityName, undefined);
  // No margin by default: LiteAPI's account default, as on the storefront.
  assert.equal("margin" in body, false);
  assert.equal(body.maxRatesPerHotel, 1);
  assert.equal(body.includeHotelData, true);
  assert.equal(body.currency, "EUR");
  assert.equal(body.guestNationality, "FR");
  assert.deepEqual(body.hotelTypeIds, CHARACTER_HOTEL_TYPE_IDS);
  assert.equal(body.aiSearch, "quiet, near the beach");
  assert.equal(buildRatesBody(params).hotelTypeIds, undefined);
});

test("buildOccupancies: one room per two adults, children shared out", () => {
  assert.deepEqual(buildOccupancies(2, [6]), [{ adults: 2, children: [6] }]);
  assert.deepEqual(buildOccupancies(5, [4, 9]), [
    { adults: 2, children: [4] },
    { adults: 2, children: [9] },
    { adults: 1, children: [] },
  ]);
});

const rate = (total: number, opts: { ssp?: number; tag?: string; localTax?: number } = {}) => ({
  boardName: "Bed and breakfast",
  retailRate: {
    total: [{ amount: total, currency: "EUR" }],
    ...(opts.ssp !== undefined ? { suggestedSellingPrice: [{ amount: opts.ssp, currency: "EUR" }] } : {}),
    taxesAndFees: opts.localTax ? [{ included: false, amount: opts.localTax, currency: "EUR" }, { included: true, amount: 50 }] : [],
  },
  cancellationPolicies: { refundableTag: opts.tag ?? "NRFN" },
});

const entry = (hotelId: string, r: ReturnType<typeof rate>) => ({
  hotelId,
  roomTypes: [{ offerId: `offer-${hotelId}`, rates: [r] }],
});

const hotelData = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Hotel ${id}`,
  main_photo: `https://static.cupid.travel/${id}.jpg`,
  latitude: 33.8,
  longitude: 10.9,
  ...extra,
});

test("parseRatesResponse filters, prices at the retail rate and ranks", () => {
  const json = {
    data: [
      entry("cheap-nrfn", rate(300, { tag: "NRFN" })),
      entry("lux-rfn", rate(900, { tag: "RFN", ssp: 1000, localTax: 12.5 })),
      entry("mid-rfn", rate(500, { tag: "RFN" })),
      entry("far-away", rate(400, { tag: "RFN" })),
      entry("no-data", rate(400, { tag: "RFN" })),
    ],
    hotels: [
      hotelData("cheap-nrfn", { rating: 9.4, stars: 5 }),
      hotelData("lux-rfn", { rating: 9.1, reviewCount: 812 }),
      hotelData("mid-rfn", { rating: 7.9 }),
      // Tunis: 340 km from Djerba, so outside the 30 km radius.
      hotelData("far-away", { latitude: 36.85, longitude: 10.25 }),
    ],
  };
  const hotels = parseRatesResponse(json, params, "https://book.example.com");
  assert.deepEqual(
    hotels.map((h) => h.hotelId),
    ["lux-rfn", "mid-rfn", "cheap-nrfn"],
  );
  const lux = hotels[0]!;
  assert.equal(lux.totalEur, 900, "the retail rate, as on the storefront, not the higher SSP");
  assert.equal(lux.payLocallyEur, 12.5, "only taxes not included are paid locally");
  assert.equal(lux.refundable, true);
  assert.equal(lux.reviews, 812);
  assert.equal(lux.nights, 3);
  assert.equal(lux.ref, hotelRef("offer-lux-rfn"));
  assert.match(lux.ref, /^hotel:[0-9a-f]{10}$/);
  // Nuitee white-label deep link: occupancies is base64 of the rooms array.
  const occ = Buffer.from(JSON.stringify([{ adults: 2, children: [] }])).toString("base64");
  assert.equal(
    lux.bookingUrl,
    `https://book.example.com/hotels/lux-rfn?checkin=2027-03-01&checkout=2027-03-04&occupancies=${encodeURIComponent(occ)}&currency=EUR`,
  );
  const decoded = JSON.parse(Buffer.from(decodeURIComponent(new URL(lux.bookingUrl!).searchParams.get("occupancies")!), "base64").toString());
  assert.deepEqual(decoded, [{ adults: 2, children: [] }]);
  assert.equal(hotels[2]!.refundable, false);
});

test("parseRatesResponse keeps at most five and fills a URL template", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g"];
  const json = { data: ids.map((id) => entry(id, rate(100))), hotels: ids.map((id) => hotelData(id)) };
  const hotels = parseRatesResponse(json, params, "https://x.example/h/{hotelId}?in={checkin}&out={checkout}&a={adults}");
  assert.equal(hotels.length, 5);
  assert.equal(hotels[0]!.bookingUrl, "https://x.example/h/a?in=2027-03-01&out=2027-03-04&a=2");
  assert.equal(parseRatesResponse(json, params, "http://insecure.example")[0]!.bookingUrl, null);
  assert.equal(parseRatesResponse(json, params)[0]!.bookingUrl, null);
});

test("parseRatesResponse survives junk", () => {
  assert.deepEqual(parseRatesResponse(null, params), []);
  assert.deepEqual(parseRatesResponse({ data: [{}], hotels: "nope" }, params), []);
});

// --- destinations ----------------------------------------------------------------

test("findDestination accepts slugs and names", () => {
  assert.equal(findDestination(DESTINATION_SEED, "djerba")?.slug, "djerba");
  assert.equal(findDestination(DESTINATION_SEED, "Sidi Bou Saïd")?.slug, "tunis-sidi-bou-said");
  assert.equal(findDestination(DESTINATION_SEED, "Tunis")?.slug, "tunis-sidi-bou-said");
  assert.equal(findDestination(DESTINATION_SEED, "Bizerte"), undefined);
});

// --- our own pricing ---------------------------------------------------------------

test("partnerStayItems prices nights and respects party size", () => {
  const rows = [
    { id: "1", name: "Dar Small", type: "dar", description: null, photos: ["https://x/1.jpg"], price_per_night_eur: "250.00", max_guests: 2 },
    { id: "2", name: "Villa Big", type: "villa", description: "Pool", photos: [], price_per_night_eur: 600, max_guests: 8 },
  ];
  const four = partnerStayItems(rows, "djerba", "2027-03-01", "2027-03-05", 4);
  assert.deepEqual(four.map((s) => s.name), ["Villa Big"]);
  assert.equal(four[0]!.totalEur, 2400);
  const two = partnerStayItems(rows, "djerba", "2027-03-01", "2027-03-05", 2);
  assert.deepEqual(two.map((s) => [s.ref, s.totalEur, s.photo]), [
    ["stay:1", 1000, "https://x/1.jpg"],
    ["stay:2", 2400, null],
  ]);
});

test("quoteTransfer picks the cheapest way to move everyone", () => {
  const rows = [
    { id: "s", vehicle: "sedan", max_guests: 3, price_eur: 100, duration_minutes: 60, is_placeholder: true },
    { id: "v", vehicle: "van", max_guests: 7, price_eur: 150, duration_minutes: 60, is_placeholder: false },
  ];
  const two = quoteTransfer(rows, "a", "b", 2)!;
  assert.equal(two.vehicle, "sedan");
  assert.equal(two.totalEur, null, "a placeholder price is never shown: on request");
  const five = quoteTransfer(rows, "a", "b", 5)!;
  assert.equal(five.vehicle, "van");
  assert.equal(five.totalEur, 150);
  const ten = quoteTransfer(rows, "a", "b", 10)!;
  assert.deepEqual([ten.vehicle, ten.vehicles, ten.totalEur], ["van", 2, 300]);
  assert.equal(quoteTransfer([], "a", "b", 2), null);
});

// --- ledger and plan ---------------------------------------------------------------

const hotelItem: HotelItem = {
  kind: "hotel", ref: "hotel:o1", hotelId: "h1", name: "Hotel One", destination: "djerba",
  stars: 5, rating: 9, reviews: 100, board: "BB", refundable: true, checkin: "2027-03-01", checkout: "2027-03-04",
  nights: 3, totalEur: 900, payLocallyEur: 15, photo: null, distanceKm: 3, bookingUrl: null,
};

test("ledgerFromMessages reads tool results only", () => {
  const ledger = ledgerFromMessages([
    { role: "user", content: [{ type: "text", text: JSON.stringify({ results: [{ ...hotelItem, ref: "hotel:from-guest" }] }) }] },
    { role: "assistant", content: [{ type: "text", text: JSON.stringify({ results: [{ ...hotelItem, ref: "hotel:from-model" }] }) }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: JSON.stringify({ source: "x", results: [hotelItem] }) }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "t2", is_error: true, content: JSON.stringify({ results: [{ ...hotelItem, ref: "hotel:err" }] }) }] },
  ]);
  assert.deepEqual([...ledger.keys()], ["hotel:o1"]);
});

test("repricePlan prices from the ledger and drops invented refs", () => {
  const ledger: Ledger = new Map<string, LedgerItem>([
    [hotelItem.ref, hotelItem],
    ["stay:s1", { kind: "partner_stay", ref: "stay:s1", name: "Dar Tozeur", destination: "tozeur", type: "dar", description: null, photo: null, maxGuests: 4, pricePerNightEur: 300, checkin: "2027-03-04", checkout: "2027-03-06", nights: 2, totalEur: 600 }],
    ["exp:e1", { kind: "experience", ref: "exp:e1", title: "Camel ride", destination: "sahara", fromPriceEur: 40, rating: 4.8, reviews: 50, duration: "2 h", photo: null, url: "https://www.viator.com/x" }],
    ["transfer:t1:1", { kind: "transfer", ref: "transfer:t1:1", from: "djerba", to: "tozeur", vehicle: "van", vehicles: 1, guests: 2, totalEur: 340, durationMinutes: 240 }],
    // Not decided yet: on request.
    ["transfer:t2:1", { kind: "transfer", ref: "transfer:t2:1", from: "tozeur", to: "sahara", vehicle: "sedan", vehicles: 1, guests: 2, totalEur: null, durationMinutes: 120 }],
    // Saved before "on request" existed: a number, but marked placeholder.
    ["transfer:t3:1", { kind: "transfer", ref: "transfer:t3:1", from: "sahara", to: "djerba", vehicle: "sedan", vehicles: 1, guests: 2, totalEur: 260, durationMinutes: 180, placeholderPrice: true }],
  ]);
  const draft = planDraftSchema.parse({
    intro: "A calm week.",
    checkin: "2027-03-01",
    checkout: "2027-03-06",
    adults: 2,
    days: [{ date: "2027-03-01", title: "Arrival", location: "Djerba", activities: ["Swim"] }],
    stays: [{ ref: "stay:s1" }, { ref: hotelItem.ref }, { ref: "hotel:invented" }, { ref: hotelItem.ref }],
    experiences: [{ ref: "exp:e1", date: "2027-03-05" }, { ref: "stay:s1" }],
    transfers: [{ ref: "transfer:t1:1" }, { ref: "transfer:t2:1" }, { ref: "transfer:t3:1" }],
    notes: ["City tax is paid at the hotel."],
  });
  const { plan, dropped } = repricePlan(draft, ledger, (s) => s.toUpperCase());
  assert.deepEqual(dropped, ["hotel:invented"]);
  assert.deepEqual(plan.stays.map((s) => s.name), ["Hotel One", "Dar Tozeur"], "sorted by check-in");
  assert.equal(plan.stays[1]!.bookedBy, "hightunis");
  assert.equal(plan.experiences[0]!.totalEur, 80, "per person x 2");
  assert.equal(plan.totals.staysEur, 1500);
  assert.deepEqual(plan.transfers.map((t) => t.totalEur), [340, null, null], "placeholders are on request");
  assert.equal(plan.totals.transfersEur, 340, "on request is left out of the totals");
  assert.equal(plan.totals.onRequestCount, 2);
  assert.equal(plan.totals.experiencesEur, 80);
  assert.equal(plan.totals.totalEur, 1920);
  assert.equal(plan.totals.payLocallyEur, 15);
  assert.equal(plan.totals.partnerLinksEur, 80);
  assert.equal(plan.totals.hightunisEur, 1840);
  const text = planSummaryText(plan);
  assert.equal(text.match(/PRICE ON REQUEST/g)?.length, 2);
  assert.match(text, /Not in the total: 2 transfers on request/);
  assert.match(text, /TOTAL EUR 1,920/);
});

test("planDraftSchema rejects a malformed plan", () => {
  assert.equal(planDraftSchema.safeParse({ intro: "x", checkin: "March 1", checkout: "2027-03-06", adults: 2, days: [] }).success, false);
});

// --- Viator ------------------------------------------------------------------------

test("parseViatorProducts maps products and floats interest matches", () => {
  const json = {
    products: [
      { productCode: "P1", title: "Medina walking tour", productUrl: "https://www.viator.com/p1?pid=P00", pricing: { summary: { fromPrice: 35 } }, reviews: { combinedAverageRating: 4.9, totalReviews: 210 }, duration: { fixedDurationInMinutes: 180 }, images: [{ isCover: true, variants: [{ url: "https://media.tacdn.com/a.jpg", width: 720 }, { url: "https://media.tacdn.com/b.jpg", width: 1200 }] }] },
      { productCode: "P2", title: "Sahara desert camel trek", productUrl: "https://www.viator.com/p2", pricing: { summary: { fromPrice: 80 } }, reviews: {}, duration: { variableDurationFromMinutes: 90, variableDurationToMinutes: 150 } },
      { productCode: "P3", title: "No URL", pricing: { summary: { fromPrice: 1 } } },
    ],
  };
  const items = parseViatorProducts(json, djerba, ["desert"]);
  assert.deepEqual(items.map((i) => i.ref), ["exp:P2", "exp:P1"]);
  assert.equal(items[1]!.duration, "3 h");
  assert.equal(items[1]!.photo, "https://media.tacdn.com/a.jpg");
  assert.equal(items[0]!.duration, "1 h 30 min – 2 h 30 min");
});

// --- regressions from the first live run ----------------------------------------------

test("hotel refs are short even though LiteAPI offerIds are 1,000+ characters", () => {
  const offerId = "GE5ESNBSIZKVUQ2PJJ".repeat(70);
  const json = {
    data: [{ hotelId: "lp1", roomTypes: [{ offerId, rates: [rate(200, { tag: "RFN" })] }] }],
    hotels: [hotelData("lp1", { rating: 0, stars: 0 })],
  };
  const [hotel] = parseRatesResponse(json, params);
  assert.ok(hotel);
  assert.equal(hotel.ref, hotelRef(offerId));
  assert.match(hotel.ref, /^hotel:[0-9a-f]{10}$/);
  assert.notEqual(hotelRef(offerId), hotelRef(offerId + "x"), "different offers, different refs");
  assert.ok(!JSON.stringify(hotel).includes(offerId), "the offerId itself never reaches the model");
  assert.equal(hotel.rating, null, "LiteAPI's 0 means no rating yet");
  assert.equal(hotel.stars, null);
});

test("a long or unknown ref is dropped, not a reason to reject the plan", () => {
  const longRef = `hotel:${"x".repeat(1300)}`;
  const draft = planDraftSchema.parse({
    intro: "Three days by the sea.",
    checkin: "2027-03-01",
    checkout: "2027-03-04",
    adults: 1,
    days: [{ date: "2027-03-01", title: "Arrival", location: "Djerba" }],
    stays: [{ ref: longRef }, { ref: hotelItem.ref }],
  });
  const { plan, dropped } = repricePlan(draft, new Map([[hotelItem.ref, hotelItem]]), (s) => s);
  assert.deepEqual(plan.stays.map((s) => s.ref), [hotelItem.ref]);
  assert.equal(dropped.length, 1);
  assert.ok(dropped[0]!.length < 50, "logged refs are shortened");
});

test("the Sahara area covers Douz and Ksar Ghilane but not Tozeur", () => {
  const sahara = DESTINATION_SEED.find((d) => d.slug === "sahara")!;
  const within = (lat: number, lng: number) => haversineMeters(sahara.lat, sahara.lng, lat, lng) <= sahara.radius_m;
  assert.ok(within(33.457, 9.02), "Douz");
  assert.ok(within(32.99, 9.64), "Ksar Ghilane");
  assert.ok(!within(33.92, 8.13), "Tozeur has its own destination");
});

test("transport add-ons: listed for the inquiry in date order, and validated", () => {
  assert.equal(addOnsText(undefined), "");
  assert.equal(addOnsText([]), "");
  assert.equal(
    addOnsText([
      { kind: "airport_dropoff", date: "2027-05-09" },
      { kind: "private_driver", date: "2027-05-05" },
      { kind: "airport_pickup", date: "2027-05-04" },
    ]),
    "TRANSPORT ADD-ONS (price on request)\n- 2027-05-04: Airport pickup\n- 2027-05-05: Private driver for the day\n- 2027-05-09: Airport drop-off",
  );

  const base = {
    sessionId: "11111111-2222-4333-8444-555555555555",
    name: "Guest",
    email: "guest@example.com",
    phone: "+33612345678",
    consent: true,
  };
  const ok = planEnquirySchema.safeParse({ ...base, addOns: [{ kind: "airport_pickup", date: "2027-05-04" }] });
  assert.equal(ok.success, true);
  assert.equal(planEnquirySchema.safeParse(base).success, true, "add-ons are optional");
  assert.equal(planEnquirySchema.safeParse({ ...base, addOns: [{ kind: "helicopter", date: "2027-05-04" }] }).success, false);
  assert.equal(planEnquirySchema.safeParse({ ...base, addOns: [{ kind: "airport_pickup", date: "4 May" }] }).success, false);
});
