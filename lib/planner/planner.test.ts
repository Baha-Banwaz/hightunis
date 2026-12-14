import { test } from "node:test";
import assert from "node:assert/strict";
import { checkExperienceDates, checkStayDates, haversineMeters, nextOccurrence, nightsBetween } from "./geo.ts";
import { TtlCache, stableKey } from "./ttl-cache.ts";
import { buildOccupancies, buildRatesBody, CHARACTER_HOTEL_TYPE_IDS, hotelRef, parseMarginPercent, parseRatesResponse, type HotelSearchParams } from "./liteapi.ts";
import { DESTINATION_SEED, findDestination } from "./destinations-seed.ts";
import { ledgerFromMessages, type HotelItem, type Ledger, type LedgerItem } from "./ledger.ts";
import { partnerStayItems, quoteTransfer } from "./pricing.ts";
import { addOnsText, planDraftSchema, planSummaryText, removedExperiencesText, removedTransfersText, repricePlan } from "./plan.ts";
import { removedItemsNote } from "./prompt.ts";
import type { Plan } from "./types.ts";
import { planEnquirySchema } from "../validation.ts";
import { experienceLimit, NoExperiencesProvider, parseViatorAvailability, parseViatorProducts, viatorPaxMix, ViatorProvider, viatorSearchBody, type PartyPrice } from "./experiences.ts";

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

test("parseRatesResponse names the priced room: the rate's name, else the room type's", () => {
  const named = { ...rate(400, { tag: "RFN" }), name: "Deluxe Sea View Room" };
  const json = {
    data: [
      { hotelId: "a", roomTypes: [{ offerId: "offer-a", name: "Double Room", rates: [named] }] },
      { hotelId: "b", roomTypes: [{ offerId: "offer-b", name: "Junior Suite", rates: [rate(500, { tag: "RFN" })] }] },
      entry("c", rate(600, { tag: "RFN" })),
    ],
    hotels: [hotelData("a", { rating: 9 }), hotelData("b", { rating: 8.8 }), hotelData("c", { rating: 8.6 })],
  };
  const byId = Object.fromEntries(parseRatesResponse(json, params).map((h) => [h.hotelId, h.room]));
  assert.deepEqual(byId, { a: "Deluxe Sea View Room", b: "Junior Suite", c: null });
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

test("the priced room goes into the plan and its summary", () => {
  const ledger: Ledger = new Map<string, LedgerItem>([[hotelItem.ref, { ...hotelItem, room: "Superior Double Room", board: "Half board" }]]);
  const draft = planDraftSchema.parse({
    intro: "x", checkin: "2027-03-01", checkout: "2027-03-04", adults: 2,
    days: [{ date: "2027-03-01", title: "Arrival", location: "Djerba", activities: [] }],
    stays: [{ ref: hotelItem.ref }], experiences: [], transfers: [], notes: [],
  });
  const { plan } = repricePlan(draft, ledger, (s) => s);
  assert.equal(plan.stays[0]!.room, "Superior Double Room");
  assert.match(planSummaryText(plan), /- Hotel One \(Superior Double Room, Half board\), /);
  // An item saved before rooms were read has none: the line stays as it was.
  const { plan: old } = repricePlan(draft, new Map([[hotelItem.ref, hotelItem]]), (s) => s);
  assert.equal(old.stays[0]!.room, null);
  assert.match(planSummaryText(old), /- Hotel One, /);
});

test("a hotel's gallery goes on its stay for the quiet days; partner stays and empty galleries get none", () => {
  const partner: LedgerItem = { kind: "partner_stay", ref: "stay:s1", name: "Dar Tozeur", destination: "tozeur", type: "dar", description: null, photo: null, maxGuests: 4, pricePerNightEur: 300, checkin: "2027-03-04", checkout: "2027-03-06", nights: 2, totalEur: 600 };
  const ledger: Ledger = new Map<string, LedgerItem>([[hotelItem.ref, hotelItem], [partner.ref, partner]]);
  const draft = planDraftSchema.parse({
    intro: "x", checkin: "2027-03-01", checkout: "2027-03-06", adults: 2,
    days: [{ date: "2027-03-01", title: "Arrival", location: "Djerba", activities: [] }],
    stays: [{ ref: hotelItem.ref }, { ref: partner.ref }], experiences: [], transfers: [], notes: [],
  });
  const gallery = ["https://static.cupid.travel/a.jpg", "https://static.cupid.travel/b.jpg"];
  const { plan } = repricePlan(draft, ledger, (s) => s, new Map(), new Map([[hotelItem.ref, gallery], [partner.ref, gallery]]));
  assert.deepEqual(plan.stays[0]!.photos, gallery);
  assert.equal("photos" in plan.stays[1]!, false, "partner stays keep their own photo");
  const { plan: none } = repricePlan(draft, ledger, (s) => s, new Map(), new Map([[hotelItem.ref, []]]));
  assert.equal("photos" in none.stays[0]!, false);
});

test("experiences the guest removed: listed from the stored plan, unknown refs ignored", () => {
  const exp = (ref: string, title: string, date: string | null) => ({ ref, title, date }) as Plan["experiences"][number];
  const plan = { experiences: [exp("exp:A", "Carthage and Sidi Bou Said day trip", "2027-02-07"), exp("exp:B", "Hammamet medina walk", null)] } as unknown as Plan;
  assert.equal(removedExperiencesText(plan, undefined), "");
  assert.equal(removedExperiencesText(plan, ["exp:nope"]), "");
  assert.equal(
    removedExperiencesText(plan, ["exp:B", "exp:A", "exp:nope"]),
    "EXPERIENCES THE GUEST REMOVED\n- 2027-02-07: Carthage and Sidi Bou Said day trip\n- no date: Hammamet medina walk",
  );
  const base = { sessionId: "11111111-2222-4333-8444-555555555555", name: "Guest", email: "guest@example.com", phone: "+33612345678", consent: true };
  assert.equal(planEnquirySchema.safeParse({ ...base, removedExperiences: ["exp:A"] }).success, true);
  assert.equal(planEnquirySchema.safeParse({ ...base, removedExperiences: Array.from({ length: 31 }, (_, i) => `e${i}`) }).success, false);
});

test("removedItemsNote names only what the tools returned", () => {
  const ledger: Ledger = new Map<string, LedgerItem>([
    ["exp:e1", { kind: "experience", ref: "exp:e1", title: 'Kairouan "holy city" tour', destination: "hammamet", fromPriceEur: 60, rating: 4.7, reviews: 80, duration: "10 h", photo: null, url: "https://www.viator.com/x" }],
    ["transfer:t1:1", { kind: "transfer", ref: "transfer:t1:1", from: "Tunis airport", to: "Hammamet", vehicle: "sedan", vehicles: 1, guests: 2, totalEur: 90, durationMinutes: 60 }],
    [hotelItem.ref, hotelItem],
  ]);
  assert.equal(removedItemsNote(undefined, ledger), null);
  assert.equal(removedItemsNote({ experiences: [], transfers: [] }, ledger), null);
  // Refs the tools never returned, or of the wrong kind, name nothing.
  assert.equal(removedItemsNote({ experiences: ["exp:invented", hotelItem.ref], transfers: ["exp:e1"] }, ledger), null);
  assert.equal(
    removedItemsNote({ experiences: ["exp:e1", "exp:e1"], transfers: ["transfer:t1:1"] }, ledger),
    '[Context from HighTunis, not from the guest: on the plan, the guest removed the experience "Kairouan \\"holy city\\" tour" (exp:e1); the transfer from Tunis airport to Hammamet (transfer:t1:1).]',
  );
});

test("parseViatorProducts maps products and floats interest matches", () => {
  const json = {
    products: [
      { productCode: "P1", title: "Medina walking tour", destinations: [{ ref: "27430", primary: true }], productUrl: "https://www.viator.com/p1?pid=P00", pricing: { summary: { fromPrice: 35 } }, reviews: { combinedAverageRating: 4.9, totalReviews: 210 }, duration: { fixedDurationInMinutes: 180 }, images: [{ isCover: true, variants: [{ url: "https://media.tacdn.com/a.jpg", width: 720 }, { url: "https://media.tacdn.com/b.jpg", width: 1200 }] }] },
      { productCode: "P2", title: "Sahara desert camel trek", destinations: [{ ref: "27430", primary: true }], productUrl: "https://www.viator.com/p2", pricing: { summary: { fromPrice: 80 } }, reviews: {}, duration: { variableDurationFromMinutes: 90, variableDurationToMinutes: 150 } },
      { productCode: "P3", title: "No URL", pricing: { summary: { fromPrice: 1 } } },
    ],
  };
  const items = parseViatorProducts(json, djerba, ["desert"]);
  assert.deepEqual(items.map((i) => i.ref), ["exp:P2", "exp:P1"]);
  assert.equal(items[1]!.duration, "3 h");
  assert.equal(items[1]!.photo, "https://media.tacdn.com/a.jpg");
  assert.equal(items[0]!.duration, "1 h 30 min – 2 h 30 min");
});

test("a longer stay gets more experiences to choose from", () => {
  assert.equal(experienceLimit(), 5, "no dates: five");
  assert.equal(experienceLimit({ from: "2027-02-05", to: "2027-02-07" }), 5, "a weekend: five");
  assert.equal(experienceLimit({ from: "2027-02-05", to: "2027-02-11" }), 7, "a week: one a day");
  assert.equal(experienceLimit({ from: "2027-02-05", to: "2027-02-19" }), 12, "a fortnight: capped at twelve");
  assert.equal(experienceLimit({ from: "bad", to: "2027-02-19" }), 5);
  const products = Array.from({ length: 15 }, (_, i) => ({
    productCode: `P${i}`, title: `Tour ${i}`, destinations: [{ ref: "27430", primary: true }], productUrl: `https://www.viator.com/p${i}`,
    pricing: { summary: { fromPrice: 30 + i } }, reviews: { combinedAverageRating: 4.5, totalReviews: 20 + i }, duration: { fixedDurationInMinutes: 180 },
  }));
  assert.equal(parseViatorProducts({ products }, djerba, []).length, 5, "five by default");
  assert.equal(parseViatorProducts({ products }, djerba, [], 12).length, 12);
});

// Shaped like the live /products/search answers of December 2026.
const viatorProduct = (code: string, title: string, extra: Record<string, unknown> = {}) => ({
  productCode: code,
  title,
  productUrl: `https://www.viator.com/tours/Djerba/x/d27430-${code}?mcid=42383&pid=P00336351&medium=api`,
  pricing: { summary: { fromPrice: 30 }, currency: "EUR" },
  reviews: { combinedAverageRating: 4.5, totalReviews: 20 },
  duration: { fixedDurationInMinutes: 180 },
  destinations: [{ ref: "27430", primary: true }],
  tags: [21972],
  ...extra,
});

test("Viator: keeps only products whose primary destination is in Tunisia", () => {
  const items = parseViatorProducts(
    {
      products: [
        // The live Djerba search returned this one: Djerba listed, Delhi primary.
        viatorProduct("89235P3", "Private : 02 Days of Taj Mahal Agra Tour From Delhi", { destinations: [{ ref: "804", primary: true }, { ref: "27430" }] }),
        viatorProduct("A1", "Djerba Highlights Half Day Tour"),
        viatorProduct("A2", "Kairouan and El Djem day trip", { destinations: [{ ref: "4457", primary: true }] }),
        viatorProduct("A3", "No destinations at all", { destinations: undefined }),
      ],
    },
    djerba,
    [],
  );
  assert.deepEqual(items.map((i) => i.ref), ["exp:A1", "exp:A2"]);
});

test("Viator: drops transfers and rentals, keeps tours that include a transfer", () => {
  const items = parseViatorProducts(
    {
      products: [
        viatorProduct("T1", "Private transfer from or to Djerba airport.", { tags: [12044, 20238] }),
        viatorProduct("T2", "Fun VIP Transfers: All Cities & Airports (1-22p) Pickup All"),
        viatorProduct("T3", "Transfer Airport Tunisia Shuttle"),
        viatorProduct("R1", "Scooter rental Djerba: Freedom, Sun & Tunisian atmosphere!", { tags: [21751, 367661] }),
        viatorProduct("K1", "Horseback riding with private transfer"),
        viatorProduct("K2", "Djerba Explore Park 3 Parks in 1 with Transfers included"),
        viatorProduct("K3", "Monastir Private City Tour", { tags: [12044] }),
      ],
    },
    djerba,
    [],
  );
  assert.deepEqual(items.map((i) => i.ref).sort(), ["exp:K1", "exp:K2", "exp:K3"]);
});

test("Viator: many good reviews outrank a single perfect one; interests still lead", () => {
  const json = {
    products: [
      viatorProduct("ONE", "Scooter tour", { reviews: { combinedAverageRating: 5, totalReviews: 1 } }),
      viatorProduct("MANY", "Medina, Carthage and Sidi Bou Said", { reviews: { combinedAverageRating: 4.812345, totalReviews: 365 } }),
      viatorProduct("MID", "Quad tour", { reviews: { combinedAverageRating: 4.6, totalReviews: 40 } }),
      viatorProduct("FOOD", "Street food tasting", { reviews: { combinedAverageRating: 4.2, totalReviews: 8 } }),
    ],
  };
  assert.deepEqual(parseViatorProducts(json, djerba, []).map((i) => i.ref), ["exp:MANY", "exp:MID", "exp:ONE", "exp:FOOD"]);
  assert.equal(parseViatorProducts(json, djerba, ["food"])[0]!.ref, "exp:FOOD");
  assert.equal(parseViatorProducts(json, djerba, [])[0]!.rating, 4.8, "rounded to one decimal");
});

test("Viator: the search asks for rated day experiences in EUR, with the guest's days", () => {
  const body = viatorSearchBody("27430", { from: "2027-04-10", to: "2027-04-12" });
  assert.deepEqual(body.filtering, {
    destination: "27430",
    durationInMinutes: { from: 60, to: 720 },
    rating: { from: 4, to: 5 },
    startDate: "2027-04-10",
    endDate: "2027-04-12",
  });
  assert.equal(body.currency, "EUR");
  assert.deepEqual(body.sorting, { sort: "DEFAULT" });
  assert.equal("startDate" in viatorSearchBody("27430").filtering, false);
});

test("ViatorProvider sends the key and dates, and explains an empty answer", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ products: [], totalCount: 0 }), { status: 200 });
  }) as unknown as typeof fetch;
  const provider = new ViatorProvider("test-key", 1000, fetchImpl);
  const out = await provider.search({ ...djerba, viator_destination_id: "27430" }, [], { from: "2027-04-10", to: "2027-04-10" });
  assert.equal(calls.length, 1);
  assert.match(calls[0]!.url, /target-lander=NONE/, "links open the tour's own page");
  assert.equal((calls[0]!.init.headers as Record<string, string>)["exp-api-key"], "test-key");
  assert.equal(JSON.parse(String(calls[0]!.init.body)).filtering.startDate, "2027-04-10");
  assert.equal(out.items.length, 0);
  assert.match(out.note ?? "", /these dates/);

  const unset = await provider.search({ ...djerba, viator_destination_id: null }, []);
  assert.equal(calls.length, 1, "no call without a Viator id");
  assert.match(unset.note ?? "", /not set up/);
  assert.match((await new NoExperiencesProvider().search()).note ?? "", /not available/);
});

test("every seeded destination has a Viator id", () => {
  for (const d of DESTINATION_SEED) assert.match(d.viator_destination_id ?? "", /^\d+$/, d.slug);
});

test("checkExperienceDates", () => {
  const today = "2026-12-08";
  assert.equal(checkExperienceDates(undefined, undefined, today), null);
  assert.equal(checkExperienceDates("2027-04-10", undefined, today), null);
  assert.equal(checkExperienceDates("2027-04-10", "2027-04-14", today), null);
  assert.match(checkExperienceDates(undefined, "2027-04-10", today)!, /from as well/);
  assert.match(checkExperienceDates("2026-04-10", "2026-04-12", today)!, /past.*use 2027-04-10/);
  assert.match(checkExperienceDates("2027-04-14", "2027-04-10", today)!, /on or after/);
  assert.match(checkExperienceDates("2027-04-01", "2027-06-01", today)!, /at most 30/);
  assert.match(checkExperienceDates("2027-13-01", undefined, today)!, /real dates/);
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

test("transfers the guest removed: listed from the stored plan, unknown refs ignored", () => {
  const transfer = (ref: string, date: string | null, to: string, vehicles = 1) => ({
    ref, from: "Djerba", to, vehicle: "sedan", vehicles, date, totalEur: null, durationMinutes: 210, bookedBy: "hightunis" as const,
  });
  const plan = { transfers: [transfer("transfer:r1:1", "2027-04-12", "Sahara (Douz & Ksar Ghilane)"), transfer("transfer:r2:2", null, "Tozeur", 2)] } as unknown as Plan;
  assert.equal(removedTransfersText(plan, undefined), "");
  assert.equal(removedTransfersText(plan, []), "");
  assert.equal(removedTransfersText(plan, ["transfer:nope:1"]), "", "a ref the plan does not have lists nothing");
  assert.equal(
    removedTransfersText(plan, ["transfer:r2:2", "transfer:r1:1", "transfer:nope:1"]),
    "TRANSFERS THE GUEST REMOVED\n- 2027-04-12: Djerba → Sahara (Douz & Ksar Ghilane), private sedan\n- no date: Djerba → Tozeur, 2 × private sedan",
  );

  const base = { sessionId: "11111111-2222-4333-8444-555555555555", name: "Guest", email: "guest@example.com", phone: "+33612345678", consent: true };
  assert.equal(planEnquirySchema.safeParse({ ...base, removedTransfers: ["transfer:r1:1"] }).success, true);
  assert.equal(planEnquirySchema.safeParse({ ...base, removedTransfers: Array.from({ length: 21 }, (_, i) => `t${i}`) }).success, false);
});

// --- the price for the guest's own party ----------------------------------------

const adultChild = {
  pricingInfo: {
    type: "PER_PERSON",
    ageBands: [
      { ageBand: "ADULT", startAge: 13, endAge: 99, minTravelersPerBooking: 1, maxTravelersPerBooking: 9 },
      { ageBand: "CHILD", startAge: 3, endAge: 12, minTravelersPerBooking: 0, maxTravelersPerBooking: 9 },
      { ageBand: "INFANT", startAge: 0, endAge: 2, minTravelersPerBooking: 0, maxTravelersPerBooking: 2 },
    ],
  },
  bookingRequirements: { minTravelersPerBooking: 1, maxTravelersPerBooking: 9 },
};

test("viatorPaxMix puts each guest in their age band", () => {
  assert.deepEqual(viatorPaxMix(adultChild, { adults: 1, childrenAges: [] }), { paxMix: [{ ageBand: "ADULT", numberOfTravelers: 1 }] });
  assert.deepEqual(viatorPaxMix(adultChild, { adults: 2, childrenAges: [8, 1, 15] }), {
    paxMix: [
      { ageBand: "ADULT", numberOfTravelers: 3 },
      { ageBand: "CHILD", numberOfTravelers: 1 },
      { ageBand: "INFANT", numberOfTravelers: 1 },
    ],
  });
});

test("viatorPaxMix uses TRAVELER for products priced per group member", () => {
  const product = { pricingInfo: { type: "UNIT", ageBands: [{ ageBand: "TRAVELER", startAge: 0, endAge: 99, minTravelersPerBooking: 1, maxTravelersPerBooking: 15 }] } };
  assert.deepEqual(viatorPaxMix(product, { adults: 2, childrenAges: [6] }), { paxMix: [{ ageBand: "TRAVELER", numberOfTravelers: 3 }] });
});

test("viatorPaxMix explains a group that is too small or too big", () => {
  const minTwo = { pricingInfo: { ageBands: [{ ageBand: "ADULT", startAge: 0, endAge: 99, minTravelersPerBooking: 2, maxTravelersPerBooking: 8 }] } };
  assert.deepEqual(viatorPaxMix(minTwo, { adults: 1, childrenAges: [] }), { reason: "needs at least 2 adults" });
  assert.deepEqual(viatorPaxMix(adultChild, { adults: 1, childrenAges: [1, 1, 2] }), { reason: "takes at most 2 infants" });
  const minFour = { ...adultChild, bookingRequirements: { minTravelersPerBooking: 4 } };
  assert.deepEqual(viatorPaxMix(minFour, { adults: 2, childrenAges: [] }), { reason: "needs at least 4 travellers" });
  assert.equal(viatorPaxMix({ title: "no pricing info" }, { adults: 1, childrenAges: [] }), null);
});

test("parseViatorAvailability takes the cheapest available option", () => {
  const json = {
    bookableItems: [
      { productOptionCode: "A", available: true, totalPrice: { price: { recommendedRetailPrice: 80.5 } } },
      { productOptionCode: "B", available: true, totalPrice: { price: { recommendedRetailPrice: 60.95 } } },
      { productOptionCode: "C", available: false, unavailableReason: "SOLD_OUT", totalPrice: { price: { recommendedRetailPrice: 10 } } },
    ],
  };
  assert.deepEqual(parseViatorAvailability(json), { bookable: true, totalEur: 60.95 });
  assert.deepEqual(parseViatorAvailability({ bookableItems: [{ available: false }] }), { bookable: false, reason: "is not running that day" });
});

test("ViatorProvider.priceFor checks the product, then availability for the party", async () => {
  const calls: { url: string; body?: unknown }[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.includes("/products/")) return new Response(JSON.stringify(adultChild));
    return new Response(JSON.stringify({ bookableItems: [{ available: true, totalPrice: { price: { recommendedRetailPrice: 60.95 } } }] }));
  }) as typeof fetch;
  const provider = new ViatorProvider("key", 1000, fetchImpl);
  const price = await provider.priceFor("TEST1P1", "2027-04-13", { adults: 1, childrenAges: [] });
  assert.deepEqual(price, { bookable: true, totalEur: 60.95 });
  assert.match(calls[0]!.url, /\/products\/TEST1P1$/);
  assert.deepEqual(calls[1]!.body, { productCode: "TEST1P1", travelDate: "2027-04-13", currency: "EUR", paxMix: [{ ageBand: "ADULT", numberOfTravelers: 1 }] });
  // The product's age bands are cached: the second check only asks availability.
  await provider.priceFor("TEST1P1", "2027-04-14", { adults: 1, childrenAges: [] });
  assert.equal(calls.filter((c) => c.url.includes("/products/")).length, 1);
});

test("repricePlan uses the party's price and leaves out what they cannot book", () => {
  const ledger: Ledger = new Map<string, LedgerItem>([
    ["exp:A", { kind: "experience", ref: "exp:A", title: "Medina walk", destination: "tunis", fromPriceEur: 55, rating: 4.8, reviews: 50, duration: "3 h", photo: null, url: "https://www.viator.com/a" }],
    ["exp:B", { kind: "experience", ref: "exp:B", title: "Private 4x4", destination: "sahara", fromPriceEur: 99, rating: 4.9, reviews: 20, duration: "8 h", photo: null, url: "https://www.viator.com/b" }],
    ["exp:C", { kind: "experience", ref: "exp:C", title: "Cooking class", destination: "tunis", fromPriceEur: 30, rating: 4.7, reviews: 9, duration: "2 h", photo: null, url: "https://www.viator.com/c" }],
  ]);
  const draft = planDraftSchema.parse({
    intro: "Solo trip.",
    checkin: "2027-04-12",
    checkout: "2027-04-15",
    adults: 1,
    days: [{ date: "2027-04-12", title: "Arrival", location: "Tunis", activities: [] }],
    stays: [],
    experiences: [{ ref: "exp:A", date: "2027-04-13" }, { ref: "exp:B", date: "2027-04-14" }, { ref: "exp:C" }],
    transfers: [],
    notes: [],
  });
  const prices = new Map<string, PartyPrice>([
    ["exp:A", { bookable: true, totalEur: 60.95 }],
    ["exp:B", { bookable: false, reason: "needs at least 2 adults" }],
  ]);
  const { plan, unbookable } = repricePlan(draft, ledger, (s) => s, prices);
  assert.deepEqual(plan.experiences.map((e) => [e.ref, e.totalEur, e.fromPriceEur, e.priceForParty ?? false]), [
    ["exp:A", 60.95, 60.95, true],
    ["exp:C", 30, 30, false],
  ]);
  assert.deepEqual(unbookable, [{ title: "Private 4x4", date: "2027-04-14", reason: "needs at least 2 adults" }]);
  assert.equal(plan.totals.experiencesEur, 90.95);
  assert.match(planSummaryText(plan), /Medina walk, 2027-04-13: EUR 60\.95 for the party/);
});
