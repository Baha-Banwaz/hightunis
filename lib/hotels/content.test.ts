import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assignSlugs,
  descriptionParagraphs,
  facilityHighlights,
  isShowablePhoto,
  mergeFeeds,
  parseDetails,
  parseFeed,
  slugify,
} from "./content.ts";

const DEST = { slug: "tunis-sidi-bou-said" };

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
  deletedAt: null,
  ...over,
});

test("parseFeed keeps rated, reviewed, live hotels and reads every field", () => {
  const feed = parseFeed(
    {
      data: [
        listed({}),
        listed({ id: "lp2", name: "Few Reviews", reviewCount: 12 }),
        listed({ id: "lp3", name: "Deleted", deletedAt: "2026-01-01" }),
        listed({ id: "lp4", name: "Low Rated", rating: 7.9 }),
        listed({ id: "lp5", name: "Unrated", rating: 0 }),
        listed({ id: "lp6", name: "String Numbers", rating: "9.2", reviewCount: "1956", stars: "4.5", chain: "Not Available" }),
      ],
    },
    DEST,
  );
  assert.deepEqual(feed.map((h) => h.liteapiId), ["lp1", "lp6"]);
  const fs = feed[0]!;
  assert.equal(fs.destinationSlug, "tunis-sidi-bou-said");
  assert.equal(fs.stars, 5);
  assert.equal(fs.photo, "https://static.cupid.travel/hotels/thumbnail/1.jpg", "the hotel's own site is not used");
  assert.deepEqual([feed[1]!.rating, feed[1]!.reviewCount, feed[1]!.stars, feed[1]!.chain], [9.2, 1956, 4.5, null]);
});

test("parseFeed drops a hotel listed twice (same name, under 1 km), keeping the one with more reviews", () => {
  const feed = parseFeed(
    {
      data: [
        listed({ id: "a", name: "Iberostar Selection Eolia Djerba", city: "Djerba Midun", latitude: 33.840555, longitude: 10.999581, reviewCount: 59 }),
        listed({ id: "b", name: "Iberostar Selection Eolia  Djerba", city: "Midoun", latitude: 33.840651, longitude: 10.999277, reviewCount: 561 }),
        listed({ id: "c", name: "The Residence", city: "Tunis", latitude: 36.88, longitude: 10.33 }),
        listed({ id: "d", name: "The Residence", city: "Douz", latitude: 33.45, longitude: 9.02 }),
      ],
    },
    DEST,
  );
  assert.deepEqual(feed.map((h) => h.liteapiId), ["b", "c", "d"], "same-named hotels far apart are both kept");
});

test("parseFeed survives junk", () => {
  assert.deepEqual(parseFeed(null, DEST), []);
  assert.deepEqual(parseFeed({ data: "x" }, DEST), []);
  assert.deepEqual(parseFeed({ data: [null, 3, { id: "x" }] }, DEST), []);
});

test("mergeFeeds counts a hotel in two radii once, under the first destination", () => {
  const a = parseFeed({ data: [listed({})] }, { slug: "tunis" });
  const b = parseFeed({ data: [listed({})] }, { slug: "hammamet" });
  const merged = mergeFeeds([a, b]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]!.destinationSlug, "tunis");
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
        { url: "https://static.cupid.travel/hotels/1.jpg", order: 5, defaultImage: true },
        { url: "https://elsewhere.example.com/3.jpg", order: 0 },
        { url: "https://static.cupid.travel/hotels/1.jpg", order: 6 },
      ],
      hotelFacilities: ["Free WiFi", "Swimming pool"],
      facilities: [{ facilityId: 1, name: "Free WiFi" }, { facilityId: 2, name: "Spa" }],
    },
  });
  assert.deepEqual(d.photos, ["https://static.cupid.travel/hotels/1.jpg", "https://static.cupid.travel/hotels/2-hd.jpg"]);
  assert.deepEqual(d.facilities, ["Free WiFi", "Swimming pool", "Spa"]);
  assert.deepEqual(d.description, ["Calm."]);
  assert.deepEqual(parseDetails({ data: { thumbnail: "https://static.cupid.travel/hotels/thumbnail/9.jpg" } }).photos, ["https://static.cupid.travel/hotels/thumbnail/9.jpg"]);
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
