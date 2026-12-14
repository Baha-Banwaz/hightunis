import { test } from "node:test";
import assert from "node:assert/strict";
import {
  amenityNames,
  captionLabel,
  estateDescription,
  estateTitle,
  photoAlts,
  stayDescription,
  stayFacts,
  stayJsonLd,
  stayNoun,
  stayTitle,
  type SeoStay,
} from "./seo.ts";

// Shapes as public.hotels holds them; facility names as Nuitee writes them.
const stay = (over: Partial<SeoStay>): SeoStay => ({
  name: "Dar El Jeld Hotel and Spa",
  slug: "dar-el-jeld-hotel-and-spa",
  kind: "hotel",
  hotel_type_id: 204,
  city: "Tunis",
  governorate: "tunis",
  stars: 5,
  address: "10, rue Dar El Jeld",
  facilities: ["Free WiFi", "Restaurant", "Spa/wellness center", "Hammam", "Terrace", "Bar"],
  description: ["Luxurious Accommodation with Top-Notch Amenities", "Dar El Jeld Hotel and Spa in Tunis offers a lavish stay."],
  photos: ["https://static.cupid.travel/hotels/1.jpg", "https://static.cupid.travel/hotels/2.jpg", "https://static.cupid.travel/hotels/3.jpg"],
  ...over,
});

const inRange = (d: string) => d.length >= 140 && d.length <= 160;

test("the title: name, town and type phrase, under 65 characters", () => {
  assert.equal(stayTitle(stay({})), "Dar El Jeld Hotel and Spa, Tunis: 5-star hotel | HighTunis");
  assert.equal(
    stayTitle(stay({ name: "Four Seasons Hotel Tunis", city: "Gammarth", hotel_type_id: 206, facilities: ["Beachfront", "Spa/wellness center"] })),
    "Four Seasons Hotel Tunis, Gammarth: beach resort | HighTunis",
  );
  assert.equal(
    stayTitle(stay({ name: "La Badira - Adult Only", city: "Hammamet", governorate: "nabeul", facilities: ["Adult only", "Beachfront"] })),
    "La Badira - Adult Only, Hammamet: adults-only hotel | HighTunis",
  );
  assert.equal(
    stayTitle(stay({ name: "Dar Ben Gacem", kind: "dar", hotel_type_id: 216, stars: null, description: ["Dar Ben Gacem, nestled in the heart of the Medina of Tunis, offers a charming stay."] })),
    "Dar Ben Gacem, Tunis: medina guest house | HighTunis",
  );
  assert.equal(
    stayTitle(stay({ name: "Camp Dunes Insolites Sabria", kind: "dar", hotel_type_id: 224, city: "Sabriyah", governorate: "kebili", stars: null })),
    "Camp Dunes Insolites Sabria, Sabriyah: desert camp | HighTunis",
    "a shorter noun when the long one doesn't fit",
  );
  // The town isn't repeated when the name says it.
  assert.equal(stayTitle(stay({ name: "The Residence Douz", city: "Douz", governorate: "kebili" })), "The Residence Douz: 5-star hotel | HighTunis");
});

test("a long name drops the type phrase, then the town, to stay near 65 characters", () => {
  const long = stayTitle(stay({ name: "Iberostar Selection Diar El Andalous", city: "Ouled Yaneg", governorate: "sfax" }));
  assert.equal(long, "Iberostar Selection Diar El Andalous, Ouled Yaneg | HighTunis");
  const longer = stayTitle(stay({ name: "TUI BLUE Scheherazade Adults Only - All Inclusive", city: "Ouled Yaneg", governorate: "sfax" }));
  assert.equal(longer, "TUI BLUE Scheherazade Adults Only - All Inclusive | HighTunis");
  // A town of a known destination: the destination and a phrase before the town alone.
  const kantaoui = stayTitle(stay({ name: "Iberostar Selection Diar El Andalous", city: "Port El Kantaoui", governorate: "sousse" }));
  assert.equal(kantaoui, "Iberostar Selection Diar El Andalous, Sousse: hotel | HighTunis");
  // Too long even alone: kept whole, never cut.
  const longest = "Villa Le Domaine Djerba Piscine Chauffée sans vis à vis";
  assert.equal(stayTitle(stay({ name: longest, city: "Mezraya", governorate: "medenine" })), `${longest}, Mezraya | HighTunis`);
});

test("the description: 140 to 160 characters, real facts only, ending with how to book", () => {
  const d = stayDescription(stay({}));
  assert.ok(inRange(d), `${d.length}: ${d}`);
  assert.match(d, /^Dar El Jeld Hotel and Spa is a 5-star hotel in Tunis with a spa, a hammam and a restaurant\./);
  assert.ok(d.endsWith("Book online or through our concierge."));
  assert.doesNotMatch(d, /Luxurious Accommodation|Top-Notch/, "Nuitee's section titles never become the description");
});

test("a villa is booked through the concierge only, so its description never says Book online", () => {
  const d = stayDescription(stay({ name: "Dar Rajli", kind: "home", hotel_type_id: 213, stars: null, facilities: ["Terrace", "Family rooms", "Free WiFi"] }));
  assert.ok(inRange(d), `${d.length}: ${d}`);
  assert.match(d, /^Dar Rajli is a villa in Tunis with a terrace, family rooms and free WiFi\./);
  assert.ok(d.endsWith("Book through our concierge."));
  assert.doesNotMatch(d, /online/);
});

test("facts come from exact facility names: nearby things and lookalikes don't count", () => {
  const f = stayFacts(stay({ facilities: ["Private beach nearby", "Beach club nearby (surcharge)", "Health or beauty spa nearby", "Billiards or pool table", "Pool toys"] }));
  assert.equal(f.privateBeach, false);
  assert.equal(f.beachfront, false);
  assert.equal(f.spa, false);
  assert.equal(f.pool, null);
  const g = stayFacts(stay({ facilities: ["Private beach area", "Indoor pool", "Outdoor pool - seasonal", "Turkish bath/Hammam", "Adult only"] }));
  assert.deepEqual([g.privateBeach, g.pool, g.hammam, g.adultsOnly], [true, "indoor and outdoor", true, true]);
});

test("in a medina only by the data's own words", () => {
  const medina = (description: string[], address: string | null = null) => stayFacts(stay({ description, address })).medina;
  assert.equal(medina(["Dar Dorra, located in the heart of La Medina district, offers rooms."]), true);
  assert.equal(medina(["Situated in Erriadh medina, this hotel is a short drive from the beach."]), true);
  assert.equal(medina(["A quiet house."], "Rue du Bain, La Medina"), true);
  assert.equal(medina(["A quiet house."], "Sousse Medina"), true);
  assert.equal(medina(["Located near major attractions like Victory Square and the Medina."]), false);
  assert.equal(medina(["Key attractions like Medina are within walking distance."]), false);
  assert.equal(medina(["A yacht club, the Medina and 2 golf courses are close."], "Rue De La Medina"), false, "a street name, not a medina");
});

test("the kind of stay comes from Nuitee's type, else the kind and the name", () => {
  assert.equal(stayNoun(stay({ hotel_type_id: 206 })), "resort");
  assert.equal(stayNoun(stay({ kind: "dar", hotel_type_id: 227 })), "riad");
  assert.equal(stayNoun(stay({ kind: "dar", hotel_type_id: 224, governorate: "kebili" })), "luxury desert camp");
  assert.equal(stayNoun(stay({ kind: "dar", hotel_type_id: 224, governorate: "nabeul" })), "luxury tent camp");
  assert.equal(stayNoun(stay({ hotel_type_id: null, name: "Seabel Rym Beach Resort" })), "resort");
  assert.equal(stayNoun(stay({ kind: "dar", hotel_type_id: null })), "dar & guest house");
  assert.equal(stayNoun(stay({ kind: "home", hotel_type_id: null, name: "Villa Phoenicia" })), "villa");
});

test("every description lands in range and no two stays share one", () => {
  const towns: [string, string][] = [["Tunis", "tunis"], ["Gammarth", "tunis"], ["Houmt Souk", "medenine"], ["Douz", "kebili"], ["Hammamet", "nabeul"]];
  const facilitySets = [[], ["Terrace"], ["Outdoor pool", "Garden"], ["Beachfront", "Private beach area", "Spa/wellness center", "Hammam", "Restaurant"], ["Adult only", "Infinity pool"]];
  const kinds: [SeoStay["kind"], number | null][] = [["hotel", 204], ["hotel", 206], ["dar", 208], ["dar", 216], ["home", 213], ["home", null]];
  const names = ["Dar Ya", "Le Patio de Mezraya", "Hotel Bel Azur Thalasso & Bungalows", "Villa Le Domaine Djerba Piscine Chauffée sans vis à vis"];
  const all: string[] = [];
  let n = 0;
  for (const name of names)
    for (const [city, governorate] of towns)
      for (const facilities of facilitySets)
        for (const [kind, hotel_type_id] of kinds) {
          const d = stayDescription(stay({ name: `${name} ${n++}`, city, governorate, facilities, kind, hotel_type_id, stars: kind === "hotel" ? 4 : null }));
          assert.ok(d.length <= 160, `${d.length}: ${d}`);
          // A stay with no facilities has nothing more to say: short rather than padded.
          if (facilities.length && !/Villa Le Domaine/.test(name)) assert.ok(inRange(d), `${d.length}: ${d}`);
          all.push(d);
        }
  assert.equal(new Set(all).size, all.length);
});

test("the admin's own title and description win when filled", () => {
  const s = stay({ seo_title: "Dar El Jeld, a palace in the Tunis medina", seo_description: "Written by hand." });
  assert.equal(stayTitle(s), "Dar El Jeld, a palace in the Tunis medina | HighTunis");
  assert.equal(stayTitle(stay({ seo_title: "Dar El Jeld | HighTunis" })), "Dar El Jeld | HighTunis");
  assert.equal(stayDescription(s), "Written by hand.");
  assert.equal(stayDescription(stay({ seo_description: "   " })), stayDescription(stay({})), "blank means generated");
});

test("alt texts: the caption when Nuitee gives one, else the town and the photo's number", () => {
  assert.deepEqual(photoAlts(stay({ photo_captions: ["pool", "", "view_surroundings"] })), [
    "Dar El Jeld Hotel and Spa: pool",
    "Dar El Jeld Hotel and Spa, Tunis: photo 2",
    "Dar El Jeld Hotel and Spa: view of the surroundings",
  ]);
  assert.deepEqual(photoAlts(stay({ photo_captions: null })).slice(0, 1), ["Dar El Jeld Hotel and Spa, Tunis: photo 1"]);
  assert.equal(captionLabel("recepcion & lobby"), "reception and lobby");
  assert.equal(captionLabel("Rooftop_Terrace"), "rooftop terrace");
  assert.equal(captionLabel(null), "");
  // Categories that say nothing about the photo fall back to "photo N".
  assert.equal(captionLabel("other"), "");
  assert.equal(captionLabel(" Unknown "), "");
  assert.equal(captionLabel("human"), "");
  assert.equal(captionLabel("balance & terrace"), "balcony or terrace");
  assert.equal(captionLabel("hotel room"), "room");
  assert.deepEqual(photoAlts(stay({ photo_captions: ["building", "other"] })).slice(0, 2), [
    "Dar El Jeld Hotel and Spa: building",
    "Dar El Jeld Hotel and Spa, Tunis: photo 2",
  ]);
});

test("JSON-LD: the right type, real fields only, and no ratings, stars or coordinates", () => {
  const ld = stayJsonLd(
    stay({
      photos: Array.from({ length: 8 }, (_, i) => `https://static.cupid.travel/hotels/${i}.jpg`),
      checkin_time: "15:00",
      checkout_time: "12:00",
    }),
    "https://www.hightunis.com",
  ) as Record<string, unknown>;
  assert.equal(ld["@type"], "Hotel");
  assert.equal(ld.url, "https://www.hightunis.com/listings/dar-el-jeld-hotel-and-spa");
  assert.equal(ld.description, stayDescription(stay({})));
  assert.equal((ld.image as string[]).length, 5);
  assert.deepEqual(ld.address, { "@type": "PostalAddress", streetAddress: "10, rue Dar El Jeld", addressLocality: "Tunis", addressCountry: "TN" });
  assert.deepEqual(
    (ld.amenityFeature as { name: string }[]).map((a) => a.name),
    ["Spa/wellness center", "Hammam", "Restaurant", "Bar", "Terrace", "Free WiFi"],
  );
  assert.equal(ld.checkinTime, "15:00");
  assert.equal(ld.checkoutTime, "12:00");
  for (const key of ["geo", "starRating", "aggregateRating", "review"]) assert.equal(key in ld, false, key);

  assert.equal(stayJsonLd(stay({ kind: "dar", hotel_type_id: 216 }), "")["@type"], "BedAndBreakfast");
  assert.equal(stayJsonLd(stay({ kind: "dar", hotel_type_id: 224 }), "")["@type"], "LodgingBusiness");
  assert.equal(stayJsonLd(stay({ kind: "home", hotel_type_id: 213 }), "")["@type"], "LodgingBusiness");
  const bare = stayJsonLd(stay({ address: null, city: null, governorate: null, facilities: [] }), "") as Record<string, unknown>;
  assert.deepEqual(bare.address, { "@type": "PostalAddress", addressCountry: "TN" });
  assert.equal("amenityFeature" in bare, false);
  assert.equal("checkinTime" in bare, false);
});

test("places travellers search for: Djerba, not Médenine; the destination before a small town", () => {
  const djerba = (over: Partial<SeoStay>) =>
    stay({ name: "Dar Rita", kind: "dar", hotel_type_id: 216, stars: null, city: "Houmt Souk", governorate: "medenine", ...over });
  assert.equal(stayTitle(djerba({})), "Dar Rita, Houmt Souk, Djerba: guest house | HighTunis");
  assert.match(stayDescription(djerba({})), / in Houmt Souk, Djerba /);
  assert.doesNotMatch(stayDescription(djerba({})), /Médenine/);
  assert.deepEqual(stayJsonLd(djerba({ address: null }), "").address, {
    "@type": "PostalAddress",
    addressLocality: "Houmt Souk",
    addressRegion: "Djerba",
    addressCountry: "TN",
  });
  // The name says Djerba already: the town alone.
  assert.equal(
    stayTitle(djerba({ name: "Seabel Rym Beach Djerba", kind: "hotel", hotel_type_id: 206, stars: 4, city: "Taguermess", facilities: ["Beachfront"] })),
    "Seabel Rym Beach Djerba, Taguermess: beach resort | HighTunis",
  );
  // No room for the town and a telling phrase: the destination keeps the phrase.
  assert.equal(
    stayTitle(djerba({ name: "Menzel Sonia Caja", city: "Aghir", facilities: ["Beachfront"] })),
    "Menzel Sonia Caja, Djerba: beachfront guest house | HighTunis",
  );
  // A mainland town of Médenine keeps its governorate.
  const mainland = djerba({ name: "Dar Mamina", city: "Sidi ash Shammakh", address: null });
  assert.match(stayDescription(mainland), / in Sidi ash Shammakh, Médenine /);
  assert.equal((stayJsonLd(mainland, "").address as Record<string, string>).addressRegion, "Médenine");
  // The destination itself: its governorate as the region, as before.
  const hammamet = stay({ name: "La Badira", city: "Hammamet", governorate: "nabeul", address: null });
  assert.equal(stayTitle(hammamet), "La Badira, Hammamet: 5-star hotel | HighTunis");
  assert.equal((stayJsonLd(hammamet, "").address as Record<string, string>).addressRegion, "Nabeul");
});

test("amenities are the facilities' own names, at most 10", () => {
  const many = ["Adult only", "Beachfront", "Private beach area", "Infinity pool", "Rooftop pool", "Outdoor pool", "Indoor pool", "Swimming pool", "Full-service spa", "Hammam", "Restaurant", "Bar"];
  assert.equal(amenityNames(many).length, 10);
  assert.deepEqual(amenityNames(["Pool toys", "Private beach nearby"]), []);
});

test("our own estates: name, location and category, and the start of their own description", () => {
  const estate = { name: "Villa Azure", location: "Sidi Bou Said", category: "Villas", description: "A white house above the bay. ".repeat(10) };
  assert.equal(estateTitle(estate), "Villa Azure, Sidi Bou Said: villa | HighTunis");
  assert.equal(estateTitle({ ...estate, seo_title: "Villa Azure by the sea" }), "Villa Azure by the sea | HighTunis");
  const d = estateDescription(estate);
  assert.ok(d.length <= 160 && d.endsWith("…"), d);
  assert.equal(estateDescription({ ...estate, description: "Short." }), "Short.");
  assert.equal(estateDescription({ ...estate, seo_description: "By hand." }), "By hand.");
});
