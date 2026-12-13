// Live prices against a fake Nuitee (patched fetch).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cardStay, checkoutUrlFor, checkStay, freshOffers, hotelRates, minRates, parseBookableOffers, parseHotelRates, parseMinRates, pickOffer, type Stay } from "./prices.ts";
import { hotelBookPath, parseBookQuery } from "./book-link.ts";

function fakeFetch(handler: (url: string, body: Record<string, unknown>) => unknown) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (async (input: string | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push({ url: String(input), body });
    const out = handler(String(input), body);
    return out instanceof Response ? out : Response.json(out);
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

test("cardStay: 2 adults, 1 night, two weeks out, across a month end", () => {
  assert.deepEqual(cardStay("2026-12-20"), { checkin: "2027-01-03", checkout: "2027-01-04", adults: 2, childrenAges: [] });
});

test("checkStay rejects bad stays", () => {
  const ok: Stay = { checkin: "2026-12-20", checkout: "2026-12-23", adults: 2, childrenAges: [5] };
  const today = "2026-12-11";
  assert.equal(checkStay(ok, today), null);
  assert.match(checkStay({ ...ok, checkin: "2026-12-01" }, today)!, /past/);
  assert.match(checkStay({ ...ok, checkout: "2026-12-20" }, today)!, /after/);
  assert.match(checkStay({ ...ok, checkout: "2027-02-20" }, today)!, /30 nights/);
  assert.match(checkStay({ ...ok, checkin: "2026-02-30" }, today)!, /dates/);
  assert.match(checkStay({ ...ok, adults: 0 }, today)!, /adults/);
  assert.match(checkStay({ ...ok, childrenAges: [18] }, today)!, /0 to 17/);
  assert.match(checkStay({ ...ok, checkin: "2028-12-20", checkout: "2028-12-21" }, today)!, /16 months/);
});

test("parseMinRates reads price, never suggestedSellingPrice, and skips empties", () => {
  const map = parseMinRates({
    data: [
      { hotelId: "a", price: 93.57, suggestedSellingPrice: 93.59 },
      { hotelId: "b", price: 0 },
      { hotelId: "c" },
      { price: 10 },
    ],
  });
  assert.deepEqual([...map], [["a", 93.57]]);
});

test("minRates asks once per hotel and stay, and caches 'no availability'", async () => {
  const stay: Stay = { checkin: "2027-03-01", checkout: "2027-03-02", adults: 2, childrenAges: [] };
  const { fetchImpl, calls } = fakeFetch(() => ({ data: [{ hotelId: "h1", price: 120 }] }));
  const first = await minRates(["h1", "h2", "h1"], stay, { apiKey: "k", fetchImpl });
  assert.deepEqual(first, { h1: 120, h2: null });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]!.body.hotelIds, ["h1", "h2"]);
  assert.equal(calls[0]!.body.currency, "EUR");
  assert.deepEqual(calls[0]!.body.occupancies, [{ adults: 2, children: [] }]);

  const second = await minRates(["h2", "h3", "h1"], stay, { apiKey: "k", fetchImpl });
  assert.deepEqual(second, { h2: null, h3: null, h1: 120 });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1]!.body.hotelIds, ["h3"]);
});

test("minRates reports a supplier failure instead of inventing prices", async () => {
  const stay: Stay = { checkin: "2027-04-01", checkout: "2027-04-02", adults: 2, childrenAges: [] };
  const { fetchImpl } = fakeFetch(() => new Response("{}", { status: 500 }));
  await assert.rejects(minRates(["x"], stay, { apiKey: "k", fetchImpl }), /LiteAPI answered 500/);
});

const rate = (name: string, board: string, tag: "RFN" | "NRFN", extra: Record<string, unknown> = {}) => ({
  name,
  boardName: board,
  retailRate: {
    total: [{ amount: 1, currency: "EUR" }],
    taxesAndFees: [
      { included: false, amount: 1.78, currency: "EUR" },
      { included: true, amount: 5.33, currency: "EUR" },
    ],
  },
  cancellationPolicies: {
    refundableTag: tag,
    cancelPolicyInfos: tag === "RFN" ? [{ cancelTime: "2026-12-18 09:59:00", amount: 99, type: "amount" }] : [],
  },
  ...extra,
});

const RATES = {
  data: [
    {
      hotelId: "lp1",
      roomTypes: [
        { offerRetailRate: { amount: 120.5 }, rates: [rate("Deluxe Sea View", "Half Board", "RFN")] },
        { offerRetailRate: { amount: 93.571 }, rates: [rate("Standard Room", "Breakfast Included", "NRFN")] },
        { offerRetailRate: { amount: 99 }, rates: [rate("Standard Room", "Breakfast Included", "NRFN")] },
        { offerRetailRate: { amount: 0 }, rates: [rate("Broken", "Room Only", "NRFN")] },
        { offerRetailRate: { amount: 150 }, rates: [] },
      ],
    },
    { hotelId: "other", roomTypes: [{ offerRetailRate: { amount: 10 }, rates: [rate("Elsewhere", "Room Only", "NRFN")] }] },
  ],
};

test("parseHotelRates: this hotel only, cheapest first, one per room/board/terms", () => {
  const offers = parseHotelRates(RATES, "lp1");
  assert.deepEqual(offers, [
    { room: "Standard Room", board: "Breakfast Included", totalEur: 93.57, payLocallyEur: 1.78, refundable: false, freeCancelUntil: null },
    { room: "Deluxe Sea View", board: "Half Board", totalEur: 120.5, payLocallyEur: 1.78, refundable: true, freeCancelUntil: "2026-12-18 09:59:00" },
  ]);
  assert.deepEqual(parseHotelRates({ data: [] }, "lp1"), []);
});

test("hotelRates adds the white-label Book link with the stay filled in", async () => {
  const stay: Stay = { checkin: "2027-05-01", checkout: "2027-05-04", adults: 3, childrenAges: [7] };
  const { fetchImpl, calls } = fakeFetch(() => RATES);
  const out = await hotelRates("lp1", stay, { apiKey: "k", fetchImpl, bookingUrlTemplate: "https://hightunis.nuitee.link" });
  assert.equal(out.nights, 3);
  assert.equal(out.offers.length, 2);
  assert.deepEqual(calls[0]!.body.hotelIds, ["lp1"]);
  assert.deepEqual(calls[0]!.body.occupancies, [{ adults: 2, children: [7] }, { adults: 1, children: [] }]);
  const url = new URL(out.bookingUrl!);
  assert.equal(url.origin + url.pathname, "https://hightunis.nuitee.link/hotels/lp1");
  assert.equal(url.searchParams.get("checkin"), "2027-05-01");
  assert.equal(url.searchParams.get("checkout"), "2027-05-04");
  assert.equal(url.searchParams.get("currency"), "EUR");

  // Cached: the same search doesn't reach Nuitee again.
  await hotelRates("lp1", stay, { apiKey: "k", fetchImpl });
  assert.equal(calls.length, 1);
});

test("liteapiMode: from the key prefix, and from LiteAPI's sandbox flag", async () => {
  const { liteapiMode } = await import("./prices.ts");
  assert.equal(liteapiMode(undefined).key, "missing");
  assert.equal(liteapiMode("sand_abc").key, "sandbox");
  assert.equal(liteapiMode("prod_abc").key, "live");
  assert.equal(liteapiMode("abc").key, "unknown");
  const stay: Stay = { checkin: "2027-06-01", checkout: "2027-06-02", adults: 2, childrenAges: [] };
  const { fetchImpl } = fakeFetch(() => ({ data: [{ hotelId: "s1", price: 50 }], sandbox: false }));
  await minRates(["s1"], stay, { apiKey: "k", fetchImpl });
  assert.equal(liteapiMode("prod_abc").lastResponseSandbox, false);
  const sb = fakeFetch(() => ({ data: [], sandbox: true }));
  await minRates(["s2"], stay, { apiKey: "k", fetchImpl: sb.fetchImpl });
  assert.equal(liteapiMode("prod_abc").lastResponseSandbox, true);
});

// --- Book: straight to the planned room's checkout ------------------------------

// Shaped like The Sindbad, Hammamet, 23 May to 6 June 2027, as LiteAPI gave it.
const SINDBAD = {
  data: [
    {
      hotelId: "lp364e9",
      roomTypes: [
        { offerId: "o-twin", offerRetailRate: { amount: 2912 }, rates: [rate("Twin Room", "Breakfast Included", "NRFN")] },
        { offerId: "o-dbl-other", offerRetailRate: { amount: 2100 }, rates: [rate("Standard Double", "Breakfast Included", "RFN")] },
        { offerId: "o-dbl", offerRetailRate: { amount: 1951.12 }, rates: [rate("Standard Double", "Breakfast Included", "RFN")] },
        { offerId: "o-dbl-hb", offerRetailRate: { amount: 2679 }, rates: [rate("Standard Double", "Half Board", "RFN")] },
        { offerRetailRate: { amount: 1500 }, rates: [rate("No offer id", "Breakfast Included", "RFN")] },
      ],
    },
  ],
};

test("pickOffer finds the room the plan priced, never another one", () => {
  const offers = parseBookableOffers(SINDBAD, "lp364e9");
  assert.deepEqual(offers.map((o) => o.offerId), ["o-dbl", "o-dbl-other", "o-dbl-hb", "o-twin"], "cheapest first, only with an offer id");
  const pick = (want: Parameters<typeof pickOffer>[1]) => pickOffer(offers, want)?.offerId ?? null;
  // The cheapest of the same room, board and terms; names compared loosely.
  assert.equal(pick({ room: "standard  DOUBLE", board: "Breakfast Included", refundable: true }), "o-dbl");
  assert.equal(pick({ room: "Twin Room", board: "Breakfast Included", refundable: false }), "o-twin");
  assert.equal(pick({ room: "Standard Double", board: "Half Board", refundable: true }), "o-dbl-hb");
  // The room is gone, or only on other terms: no pick, so the guest chooses on the hotel's page.
  assert.equal(pick({ room: "Junior Suite", board: "Breakfast Included", refundable: true }), null);
  assert.equal(pick({ room: "Twin Room", board: "Breakfast Included", refundable: true }), null);
  // Plans saved before rooms were kept: the same board and terms.
  assert.equal(pick({ room: null, board: "Half Board", refundable: true }), "o-dbl-hb");
});

test("freshOffers asks Nuitee on every click: offer ids expire", async () => {
  const stay: Stay = { checkin: "2027-05-23", checkout: "2027-06-06", adults: 2, childrenAges: [] };
  const { fetchImpl, calls } = fakeFetch(() => SINDBAD);
  await freshOffers("lp364e9", stay, { apiKey: "k", fetchImpl });
  const again = await freshOffers("lp364e9", stay, { apiKey: "k", fetchImpl });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0]!.body.hotelIds, ["lp364e9"]);
  assert.equal(calls[0]!.body.currency, "EUR");
  assert.equal(again[0]!.offerId, "o-dbl");
});

test("checkoutUrlFor opens the white-label checkout for one offer", () => {
  assert.equal(
    checkoutUrlFor("https://hightunis.nuitee.link", "abc/+="),
    "https://hightunis.nuitee.link/booking?offerId=abc%2F%2B%3D&currency=EUR&language=en",
  );
  // A template: only its origin is used.
  assert.equal(
    checkoutUrlFor("https://book.example.com/hotels/{hotelId}?in={checkin}", "o1"),
    "https://book.example.com/booking?offerId=o1&currency=EUR&language=en",
  );
  assert.equal(checkoutUrlFor("http://insecure.example", "o1"), null);
  assert.equal(checkoutUrlFor(undefined, "o1"), null);
  assert.equal(checkoutUrlFor("not a url", "o1"), null);
});

test("the Book link carries the stay and what was priced, and reads back", () => {
  const stay = { checkin: "2027-05-23", checkout: "2027-06-06", adults: 2, childrenAges: [4, 9] };
  const want = { room: "Standard Double", board: "Breakfast Included", refundable: true };
  const path = hotelBookPath("lp364e9", stay, want);
  assert.equal(
    path,
    "/api/hotels/lp364e9/book?checkin=2027-05-23&checkout=2027-06-06&adults=2&children=4%2C9&room=Standard+Double&board=Breakfast+Included&refundable=1",
  );
  const back = parseBookQuery(new URL(path, "https://www.hightunis.com").searchParams);
  assert.deepEqual(back, { stay, want });
  // Nothing priced beyond the stay: nothing to match on.
  const bare = parseBookQuery(new URL(hotelBookPath("x", { ...stay, childrenAges: [] }, {}), "https://h.example").searchParams);
  assert.deepEqual(bare, { stay: { ...stay, childrenAges: [] }, want: { room: null, board: null, refundable: null } });
  // Malformed links are refused.
  assert.equal(parseBookQuery(new URLSearchParams("checkin=23 May&checkout=2027-06-06&adults=2")), null);
  assert.equal(parseBookQuery(new URLSearchParams("checkin=2027-05-23&checkout=2027-06-06&adults=two")), null);
  assert.equal(parseBookQuery(new URLSearchParams("checkin=2027-05-23&checkout=2027-06-06&adults=2&children=4,x")), null);
});
