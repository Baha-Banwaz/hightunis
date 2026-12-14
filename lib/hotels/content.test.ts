import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assignSlugs,
  clockTime,
  descriptionBlocks,
  descriptionParagraphs,
  facilityHighlights,
  isShowablePhoto,
  parseDetails,
  parseStays,
  selectFeed,
  slugify,
  type FeedHotel,
} from "./content.ts";

const DESTS = [{ slug: "tunis-sidi-bou-said", lat: 36.85, lng: 10.25, radius_m: 25000 }];

// Shapes as /data/hotels returns them (numbers sometimes as strings).
const listed = (over: Record<string, unknown>) => ({
  id: "lp1",
  name: "Four Seasons Hotel Tunis",
  city: "Gammarth",
  stars: 5,
  rating: 8.9,
  reviewCount: 843,
  latitude: 36.92,
  longitude: 10.29,
  address: "Zone Touristique Cap Gammarth",
  chain: "Four Seasons Hotels and Resorts",
  main_photo: "https://www.fourseasons.com/alt/img.jpg",
  thumbnail: "https://static.cupid.travel/hotels/thumbnail/1.jpg",
  hotelDescription: "<p>Sea views.</p>",
  hotelTypeId: 204,
  deletedAt: null,
  ...over,
});

test("parseStays reads every field and places each stay", () => {
  const stays = parseStays(
    [
      listed({}),
      listed({ id: "lp6", name: "String Numbers", rating: "9.2", reviewCount: "1956", stars: "4.5", chain: "Not Available", hotelTypeId: "216", city: "Tozeur", latitude: 33.9, longitude: 8.1 }),
    ],
    DESTS,
  );
  assert.deepEqual(stays.map((h) => h.liteapiId), ["lp1", "lp6"]);
  const fs = stays[0]!;
  assert.equal(fs.kind, "hotel");
  assert.equal(fs.governorate, "tunis");
  assert.equal(fs.destinationSlug, "tunis-sidi-bou-said");
  assert.equal(fs.stars, 5);
  assert.equal(fs.hotelTypeId, 204);
  assert.equal(fs.photo, "https://static.cupid.travel/hotels/thumbnail/1.jpg", "the hotel's own site is not used");
  const dar = stays[1]!;
  assert.deepEqual([dar.kind, dar.governorate, dar.destinationSlug], ["dar", "tozeur", null], "outside every planner destination");
  assert.deepEqual([dar.rating, dar.reviewCount, dar.stars, dar.chain], [9.2, 1956, 4.5, null]);
});

test("parseStays drops deleted stays, other kinds, stays without a photo we may show or a place in Tunisia", () => {
  const stays = parseStays(
    [
      listed({ id: "ok" }),
      listed({ id: "deleted", deletedAt: "2026-01-01" }),
      listed({ id: "apartment", hotelTypeId: 201 }),
      listed({ id: "no-type", hotelTypeId: null }),
      listed({ id: "no-photo", thumbnail: null }),
      listed({ id: "paris", latitude: 48.85, longitude: 2.35 }),
      listed({ id: "no-coords", latitude: null, longitude: null }),
    ],
    DESTS,
  );
  assert.deepEqual(stays.map((h) => h.liteapiId), ["ok"]);
});

test("parseStays survives junk", () => {
  assert.deepEqual(parseStays(null), []);
  assert.deepEqual(parseStays("x"), []);
  assert.deepEqual(parseStays([null, 3, { id: "x" }]), []);
});

const stay = (over: Partial<FeedHotel>): FeedHotel => ({
  liteapiId: "x",
  name: "X",
  kind: "hotel",
  hotelTypeId: 204,
  city: null,
  governorate: "tunis",
  destinationSlug: null,
  stars: 5,
  rating: 9,
  reviewCount: 500,
  address: null,
  lat: 36.9,
  lng: 10.3,
  chain: null,
  photo: "https://static.cupid.travel/x.jpg",
  descriptionHtml: null,
  ...over,
});

test("selectFeed applies each kind's bar", () => {
  const ids = selectFeed([
    stay({ liteapiId: "h-ok", name: "H ok" }),
    stay({ liteapiId: "h-3star", name: "H 3", stars: 3 }),
    stay({ liteapiId: "h-few", name: "H few", reviewCount: 40 }),
    stay({ liteapiId: "h-low", name: "H low", rating: 8.4 }),
    stay({ liteapiId: "d-ok", name: "D ok", kind: "dar", stars: null, reviewCount: 20 }),
    stay({ liteapiId: "d-few", name: "D few", kind: "dar", reviewCount: 19 }),
    stay({ liteapiId: "v-ok", name: "V ok", kind: "home", rating: 9.1, reviewCount: 10 }),
    stay({ liteapiId: "v-low", name: "V low", kind: "home", rating: 8.9, reviewCount: 300 }),
  ]).map((h) => h.liteapiId);
  assert.deepEqual(ids, ["h-ok", "d-ok", "v-ok"]);
});

test("selectFeed tops up a thin governorate with its best hotels and dars, up to 3", () => {
  const feed = selectFeed([
    // Tunis is full: nothing added there.
    stay({ liteapiId: "t1", name: "T1" }),
    stay({ liteapiId: "t2", name: "T2" }),
    stay({ liteapiId: "t3", name: "T3" }),
    stay({ liteapiId: "t-low", name: "T low", rating: 8 }),
    // Gafsa has one strict stay and four candidates.
    stay({ liteapiId: "g1", name: "G1", governorate: "gafsa" }),
    stay({ liteapiId: "g-75", name: "G 7.5", governorate: "gafsa", rating: 7.5, stars: 3, reviewCount: 10 }),
    stay({ liteapiId: "g-80", name: "G 8.0", governorate: "gafsa", rating: 8, kind: "dar" }),
    stay({ liteapiId: "g-82", name: "G 8.2", governorate: "gafsa", rating: 8.2 }),
    stay({ liteapiId: "g-few", name: "G few", governorate: "gafsa", rating: 9, reviewCount: 9 }),
    stay({ liteapiId: "g-villa", name: "G villa", governorate: "gafsa", kind: "home", rating: 8.8 }),
  ]);
  assert.deepEqual(feed.map((h) => h.liteapiId), ["t1", "t2", "t3", "g1", "g-82", "g-80"]);
});

test("selectFeed keeps one entry for a stay Nuitee lists twice, the one with more reviews", () => {
  const feed = selectFeed([
    stay({ liteapiId: "a", name: "Iberostar Selection Eolia Djerba", city: "Djerba Midun", lat: 33.840555, lng: 10.999581, reviewCount: 59 }),
    stay({ liteapiId: "b", name: "Iberostar Selection Eolia  Djerba", city: "Midoun", lat: 33.840651, lng: 10.999277, reviewCount: 561 }),
    stay({ liteapiId: "c", name: "The Residence", city: "Tunis", lat: 36.88, lng: 10.33 }),
    stay({ liteapiId: "d", name: "The Residence", city: "Douz", lat: 33.45, lng: 9.02 }),
  ]);
  assert.deepEqual(feed.map((h) => h.liteapiId), ["b", "c", "d"], "same-named stays far apart are both kept");
});

test("isShowablePhoto allows https on cupid.travel only", () => {
  assert.equal(isShowablePhoto("https://static.cupid.travel/hotels/1.jpg"), true);
  assert.equal(isShowablePhoto("https://cupid.travel/x.jpg"), true);
  assert.equal(isShowablePhoto("http://static.cupid.travel/hotels/1.jpg"), false);
  assert.equal(isShowablePhoto("https://www.fourseasons.com/img.jpg"), false);
  assert.equal(isShowablePhoto("https://evilcupid.travel.example.com/x.jpg"), false);
  assert.equal(isShowablePhoto("not a url"), false);
  assert.equal(isShowablePhoto(null), false);
});

test("descriptionParagraphs turns Nuitee's HTML into headings and paragraphs", () => {
  const html =
    "<p><strong>Luxurious Accommodation</strong><br>Indulge in comfort &amp; style at the hotel.</p>" +
    "<h2>Prime Beachfront Location</h2>\n\nSteps from the sea &#8211; really.<p>Experience luxury and comfort. Book now for an unforgettable stay!</p>" +
    "<script>alert(1)</script><p>Plain <em>text</em> &nbsp; here.</p>";
  assert.deepEqual(descriptionParagraphs(html), [
    "## Luxurious Accommodation",
    "Indulge in comfort & style at the hotel.",
    "## Prime Beachfront Location",
    "Steps from the sea – really.",
    "Plain text here.",
  ]);
  assert.deepEqual(descriptionParagraphs(null), []);
  assert.deepEqual(descriptionParagraphs("<p><strong>Only a heading</strong><br></p>"), []);
});

test("parseDetails puts the cover first, keeps CDN photos only, and dedupes facilities", () => {
  const d = parseDetails({
    data: {
      hotelDescription: "<p>Calm.</p>",
      thumbnail: "https://static.cupid.travel/hotels/thumbnail/9.jpg",
      hotelImages: [
        { url: "https://static.cupid.travel/hotels/2.jpg", urlHd: "https://static.cupid.travel/hotels/2-hd.jpg", order: 2, defaultImage: false },
        { url: "https://static.cupid.travel/hotels/1.jpg", order: 5, defaultImage: true, caption: "" },
        { url: "https://elsewhere.example.com/3.jpg", order: 0, caption: "pool" },
        { url: "https://static.cupid.travel/hotels/1.jpg", order: 6, caption: "building" },
      ],
      policyAttributes: { checkIn: { from: "15:00", until: "23:00" }, checkOut: { until: "12:00" } },
      hotelFacilities: ["Free WiFi", "Swimming pool"],
      facilities: [{ facilityId: 1, name: "Free WiFi" }, { facilityId: 2, name: "Spa" }],
    },
  });
  assert.deepEqual(d.photos, ["https://static.cupid.travel/hotels/1.jpg", "https://static.cupid.travel/hotels/2-hd.jpg"]);
  assert.deepEqual(d.photoCaptions, ["building", ""], "each caption stays with its photo");
  assert.deepEqual([d.checkinTime, d.checkoutTime], ["15:00", "12:00"]);
  assert.deepEqual(d.facilities, ["Free WiFi", "Swimming pool", "Spa"]);
  assert.deepEqual(d.description, ["Calm."]);
  assert.deepEqual(parseDetails({ data: { thumbnail: "https://static.cupid.travel/hotels/thumbnail/9.jpg" } }).photos, ["https://static.cupid.travel/hotels/thumbnail/9.jpg"]);
});

test("check-in times read as 24-hour HH:MM, from either of Nuitee's fields", () => {
  assert.equal(clockTime("15:00"), "15:00");
  assert.equal(clockTime("03:00 PM"), "15:00");
  assert.equal(clockTime("12:00 PM"), "12:00");
  assert.equal(clockTime("12:30 AM"), "00:30");
  assert.equal(clockTime("9:00"), "09:00");
  for (const bad of ["", "noon", "25:00", "13:00 PM", "12:60", null, 15]) assert.equal(clockTime(bad), null, String(bad));
  const old = parseDetails({ data: { checkinCheckoutTimes: { checkin_start: "02:00 PM", checkout: "11:00 AM" } } });
  assert.deepEqual([old.checkinTime, old.checkoutTime], ["14:00", "11:00"]);
  const none = parseDetails({ data: {} });
  assert.deepEqual([none.checkinTime, none.checkoutTime, none.photoCaptions], [null, null, []]);
});

test("descriptionBlocks shows Nuitee's unmarked section titles as headings", () => {
  assert.deepEqual(
    descriptionBlocks([
      "Luxurious Accommodation with Top-Notch Amenities",
      "Dar El Jeld offers a lavish stay.",
      "## Dining",
      "A restaurant, a bar.",
      "Short, but a sentence.",
      "The last line is never a title",
    ]),
    [
      { heading: true, text: "Luxurious Accommodation with Top-Notch Amenities" },
      { heading: false, text: "Dar El Jeld offers a lavish stay." },
      { heading: true, text: "Dining" },
      { heading: false, text: "A restaurant, a bar." },
      { heading: false, text: "Short, but a sentence." },
      { heading: false, text: "The last line is never a title" },
    ],
  );
  assert.deepEqual(descriptionBlocks(null), []);
});

test("facilityHighlights names what matters, in a fixed order", () => {
  assert.deepEqual(facilityHighlights(["Free WiFi", "Outdoor swimming pool", "Spa and wellness centre", "Private beach area", "Bar", "Lift"]), [
    "Beach",
    "Swimming pool",
    "Spa",
    "Bar",
    "Free WiFi",
  ]);
});

test("slugs come from the name, and a clash gets the town, then a number", () => {
  assert.equal(slugify("Dar El Jeld Hotel and Spa"), "dar-el-jeld-hotel-and-spa");
  assert.equal(slugify("Hôtel Él Mouradi – Gammarth!"), "hotel-el-mouradi-gammarth");
  const slugs = assignSlugs(
    [
      { liteapiId: "a", name: "The Residence", city: "Tunis" },
      { liteapiId: "b", name: "The Residence", city: "Douz" },
      { liteapiId: "c", name: "The Residence", city: "Douz" },
    ],
    new Set(["the-residence"]),
  );
  assert.deepEqual([...slugs.values()], ["the-residence-tunis", "the-residence-douz", "the-residence-2"]);
});
