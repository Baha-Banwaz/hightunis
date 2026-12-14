// syncHotels against a fake Nuitee (patched fetch) and an in-memory store.
import { test } from "node:test";
import assert from "node:assert/strict";
import { syncHotels, SyncAborted, type HotelStore, type HotelUpsert, type StoredHotel } from "./sync.ts";

const DESTS = [
  { slug: "tunis", name: "Tunis", lat: 36.85, lng: 10.25, radius_m: 25000, viator_destination_id: null },
  { slug: "djerba", name: "Djerba", lat: 33.82, lng: 10.95, radius_m: 30000, viator_destination_id: null },
];
const TUNIS: [number, number] = [36.92, 10.29];
const DJERBA: [number, number] = [33.86, 10.98];
const GAFSA: [number, number] = [34.42, 8.78];
const hotel = (id: string, name: string, city: string, [latitude, longitude]: [number, number] = TUNIS, over: Record<string, unknown> = {}) => ({
  id, name, city, latitude, longitude, hotelTypeId: 204, stars: 5, rating: 9, reviewCount: 500,
  thumbnail: `https://static.cupid.travel/hotels/thumbnail/${id}.jpg`, hotelDescription: `<p>${name} list text.</p>`, ...over,
});

function fakeNuitee(list: unknown[], opts: { failList?: boolean; failDetails?: string[] } = {}) {
  const calls: string[] = [];
  const fetchImpl = (async (input: string | URL) => {
    const url = new URL(String(input));
    calls.push(url.pathname + url.search);
    if (url.pathname.endsWith("/data/hotels")) {
      if (opts.failList) return new Response("{}", { status: 503 });
      return Response.json({ data: list, total: list.length });
    }
    const id = url.searchParams.get("hotelId")!;
    if (opts.failDetails?.includes(id)) return new Response("{}", { status: 500 });
    return Response.json({
      data: {
        hotelDescription: `<p>${id} details.</p>`,
        hotelImages: [{ url: `https://static.cupid.travel/hotels/${id}-a.jpg`, defaultImage: true, caption: "pool" }],
        hotelFacilities: ["Spa"],
        policyAttributes: { checkIn: { from: "14:00" }, checkOut: { until: "11:00" } },
      },
    });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

function memoryStore(rows: (StoredHotel & Omit<Partial<HotelUpsert>, "photo_captions"> & { featured?: boolean })[] = [], estates: string[] = []) {
  const db = new Map(rows.map((r) => [r.liteapi_id, { ...r }]));
  const store: HotelStore = {
    async existing() {
      return [...db.values()].map(({ liteapi_id, slug, synced_at, photos, in_feed, photo_captions }) => ({
        liteapi_id,
        slug,
        synced_at,
        photos: photos ?? null,
        in_feed,
        ...(photo_captions !== undefined ? { photo_captions } : {}),
      }));
    },
    async estateSlugs() {
      return estates;
    },
    async upsert(list) {
      for (const r of list) db.set(r.liteapi_id, { ...(db.get(r.liteapi_id) ?? { synced_at: new Date(0).toISOString(), photos: [] }), ...r });
    },
    async markOutOfFeed(keep) {
      const out: string[] = [];
      for (const r of db.values()) if (r.in_feed && !keep.includes(r.liteapi_id)) { r.in_feed = false; out.push(r.name ?? r.liteapi_id); }
      return out;
    },
  };
  return { store, db };
}

const NOW = new Date("2027-03-01T02:00:00Z");

test("a first sync adds every hotel with its details and a slug", async () => {
  const { fetchImpl, calls } = fakeNuitee([hotel("lp1", "Four Seasons Hotel Tunis", "Gammarth"), hotel("lp2", "Hasdrubal Prestige", "Djerba", DJERBA)]);
  const { store, db } = memoryStore([], ["four-seasons-hotel-tunis"]);
  const r = await syncHotels(DESTS, store, { apiKey: "k", fetchImpl, now: NOW, retryDelayScale: 0 });
  assert.deepEqual(r.added, ["Four Seasons Hotel Tunis", "Hasdrubal Prestige"]);
  assert.deepEqual(r.addedSlugs, [db.get("lp1")!.slug, db.get("lp2")!.slug]);
  assert.equal(r.detailsFetched, 2);
  const fs = db.get("lp1")!;
  assert.equal(fs.slug, "four-seasons-hotel-tunis-gammarth", "an estate already has the plain slug");
  assert.deepEqual(fs.photos, ["https://static.cupid.travel/hotels/lp1-a.jpg"]);
  assert.deepEqual(fs.description, ["lp1 details."]);
  assert.equal(fs.destination_slug, "tunis");
  assert.equal(fs.governorate_auto, "tunis");
  assert.equal(fs.kind, "hotel");
  assert.equal(db.get("lp2")!.governorate_auto, "medenine");
  assert.equal(fs.synced_at, NOW.toISOString());
  assert.equal(fs.hotel_type_id, 204);
  assert.deepEqual(fs.photo_captions, ["pool"]);
  assert.deepEqual([fs.checkin_time, fs.checkout_time], ["14:00", "11:00"]);
  const list = calls.filter((c) => c.startsWith("/v3.0/data/hotels"));
  assert.equal(list.length, 1, "one countrywide list");
  assert.match(list[0]!, /countryCode=TN/);
  assert.match(list[0]!, /hotelTypeIds=204%2C206/);
});

test("a later sync keeps slugs and the admin's choices, refreshes only stale details, and drops what no longer matches", async () => {
  const recent = new Date(NOW.getTime() - 24 * 3600e3).toISOString();
  const old = new Date(NOW.getTime() - 9 * 24 * 3600e3).toISOString();
  const { fetchImpl, calls } = fakeNuitee([hotel("lp1", "Four Seasons Hotel Tunis", "Gammarth"), hotel("lp3", "New Dar", "Tunis", TUNIS, { hotelTypeId: 216 }), hotel("lp2", "Hasdrubal Prestige", "Djerba", DJERBA)]);
  const { store, db } = memoryStore([
    { liteapi_id: "lp1", slug: "custom-slug", synced_at: recent, photos: ["https://static.cupid.travel/x.jpg"], in_feed: true, featured: true, description: ["kept"] },
    { liteapi_id: "lp2", slug: "hasdrubal", synced_at: old, photos: ["https://static.cupid.travel/y.jpg"], in_feed: true },
    { liteapi_id: "lp9", slug: "gone", synced_at: recent, photos: [], in_feed: true, name: "Gone Hotel" },
  ]);
  const r = await syncHotels(DESTS, store, { apiKey: "k", fetchImpl, now: NOW, retryDelayScale: 0 });
  assert.deepEqual(r.added, ["New Dar"]);
  assert.deepEqual(r.dropped, ["Gone Hotel"]);
  assert.equal(r.detailsFetched, 2, "the new hotel and the 9-day-old one");
  assert.ok(!calls.some((c) => c.includes("hotelId=lp1")), "fresh details are not fetched again");
  const fs = db.get("lp1")!;
  assert.equal(fs.slug, "custom-slug");
  assert.equal(fs.featured, true);
  assert.deepEqual(fs.description, ["kept"], "not overwritten when details were not refreshed");
  assert.equal(db.get("lp9")!.in_feed, false);
  assert.equal(db.get("lp3")!.kind, "dar");
  assert.deepEqual(r.byKind, { hotel: 2, dar: 1, home: 0 });
});

test("details saved before captions were kept are fetched again, however recent", async () => {
  const recent = new Date(NOW.getTime() - 24 * 3600e3).toISOString();
  const { fetchImpl, calls } = fakeNuitee([hotel("lp1", "Four Seasons Hotel Tunis", "Gammarth", TUNIS, { hotelTypeId: 206 }), hotel("lp2", "Hasdrubal Prestige", "Djerba", DJERBA)]);
  const { store, db } = memoryStore([
    { liteapi_id: "lp1", slug: "four-seasons", synced_at: recent, photos: ["https://static.cupid.travel/x.jpg"], in_feed: true, photo_captions: null },
    { liteapi_id: "lp2", slug: "hasdrubal", synced_at: recent, photos: ["https://static.cupid.travel/y.jpg"], in_feed: true, photo_captions: [""] },
  ]);
  const r = await syncHotels(DESTS, store, { apiKey: "k", fetchImpl, now: NOW, retryDelayScale: 0 });
  assert.equal(r.detailsFetched, 1);
  assert.ok(calls.some((c) => c.includes("hotelId=lp1")) && !calls.some((c) => c.includes("hotelId=lp2")));
  assert.deepEqual(db.get("lp1")!.photo_captions, ["pool"]);
  assert.equal(db.get("lp1")!.hotel_type_id, 206, "the type comes with the list, every run");
  assert.equal(db.get("lp2")!.hotel_type_id, 204);
});

test("a list that fails stops the sync before anything changes", async () => {
  const { fetchImpl } = fakeNuitee([hotel("lp1", "Four Seasons Hotel Tunis", "Gammarth")], { failList: true });
  const { store, db } = memoryStore([{ liteapi_id: "lp2", slug: "hasdrubal", synced_at: NOW.toISOString(), photos: [], in_feed: true }]);
  await assert.rejects(syncHotels(DESTS, store, { apiKey: "k", fetchImpl, now: NOW, retryDelayScale: 0 }), SyncAborted);
  assert.equal(db.get("lp2")!.in_feed, true);
  assert.equal(db.size, 1);
});

test("an empty answer from Nuitee changes nothing", async () => {
  const { fetchImpl } = fakeNuitee([]);
  const { store } = memoryStore();
  await assert.rejects(syncHotels(DESTS, store, { apiKey: "k", fetchImpl, now: NOW, retryDelayScale: 0 }), SyncAborted);
});

test("a new hotel whose details fail still gets the list's photo and text, and is retried next time", async () => {
  const { fetchImpl } = fakeNuitee([hotel("lp1", "Four Seasons Hotel Tunis", "Gammarth")], { failDetails: ["lp1"] });
  const { store, db } = memoryStore();
  const r = await syncHotels(DESTS, store, { apiKey: "k", fetchImpl, now: NOW, retryDelayScale: 0 });
  assert.deepEqual(r.detailsFailed, ["Four Seasons Hotel Tunis"]);
  const fs = db.get("lp1")!;
  assert.deepEqual(fs.photos, ["https://static.cupid.travel/hotels/thumbnail/lp1.jpg"]);
  assert.deepEqual(fs.description, ["Four Seasons Hotel Tunis list text."]);
  assert.equal(fs.synced_at, new Date(0).toISOString());
});

test("a run fetches a limited number of details, best-rated new stays first; the rest wait with the list's photo", async () => {
  const list = Array.from({ length: 5 }, (_, i) => hotel(`n${i}`, `Stay ${i}`, "Gafsa", GAFSA, { rating: 8.5 + i * 0.1 }));
  const { fetchImpl, calls } = fakeNuitee(list);
  const { store, db } = memoryStore();
  const r = await syncHotels(DESTS, store, { apiKey: "k", fetchImpl, now: NOW, retryDelayScale: 0, detailsPerRun: 2 });
  assert.equal(r.detailsFetched, 2);
  assert.equal(r.detailsWaiting, 3);
  assert.deepEqual(calls.filter((c) => c.includes("hotelId=")).map((c) => c.match(/hotelId=(\w+)/)![1]).sort(), ["n3", "n4"]);
  assert.deepEqual(db.get("n0")!.photos, ["https://static.cupid.travel/hotels/thumbnail/n0.jpg"]);
  assert.equal(db.get("n0")!.synced_at, new Date(0).toISOString(), "fetched by a later run");
  assert.equal(db.get("n0")!.destination_slug, null, "outside the planner's destinations");

  // The next run picks up the ones still waiting.
  const r2 = await syncHotels(DESTS, store, { apiKey: "k", fetchImpl, now: NOW, retryDelayScale: 0, detailsPerRun: 2 });
  assert.equal(r2.detailsFetched, 2);
  assert.equal(r2.detailsWaiting, 1);
});

test("no new details fetch starts after the time budget", async () => {
  let t = 0;
  const { fetchImpl } = fakeNuitee([hotel("a", "A", "Tunis"), hotel("b", "B", "Gafsa", GAFSA), hotel("c", "C", "Djerba", DJERBA)]);
  const slowFetch = (async (input: string | URL, init?: RequestInit) => {
    if (String(input).includes("hotelId=")) t += 20_000;
    return fetchImpl(input, init);
  }) as typeof fetch;
  const { store } = memoryStore();
  const r = await syncHotels(DESTS, store, { apiKey: "k", fetchImpl: slowFetch, now: NOW, retryDelayScale: 0, clock: () => t });
  assert.ok(r.detailsFetched < 3, `fetched ${r.detailsFetched}`);
  assert.equal(r.detailsFetched + r.detailsWaiting, 3);
});
