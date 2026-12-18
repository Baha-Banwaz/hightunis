import { test } from "node:test";
import assert from "node:assert/strict";
import {
  captionLabelFr,
  estateCategoryFr,
  estateTitleFr,
  inPlace,
  ofPlace,
  photoAltsFr,
  stayDescriptionFr,
  stayJsonLdFr,
  stayNounFr,
  stayTitleFr,
} from "./seo-fr.ts";
import { stayDescription, stayTitle, type SeoStay } from "./seo.ts";

// The same shapes as seo.test.ts: public.hotels' English row, facility names as Nuitee writes them.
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

test("the French title: name, place and a French type phrase, under 65 characters", () => {
  assert.equal(stayTitleFr(stay({})), "Dar El Jeld Hotel and Spa, Tunis : hôtel 5 étoiles | HighTunis");
  assert.equal(
    stayTitleFr(stay({ name: "Dar Ben Gacem", kind: "dar", hotel_type_id: 216, stars: null, description: ["Dar Ben Gacem, nestled in the heart of the Medina of Tunis, offers a charming stay."] })),
    "Dar Ben Gacem, Tunis : maison d'hôtes dans la médina | HighTunis",
  );
  assert.equal(
    stayTitleFr(stay({ name: "La Badira", city: "Hammamet", governorate: "nabeul", facilities: ["Adult only"] })),
    "La Badira, Hammamet : hôtel réservé aux adultes | HighTunis",
  );
  assert.equal(
    stayTitleFr(stay({ name: "Dar Ya", kind: "dar", hotel_type_id: 208, stars: null, facilities: ["Adults only"] })),
    "Dar Ya, Tunis : chambre d'hôtes réservée aux adultes | HighTunis",
    "the adjective agrees with a feminine noun",
  );
  assert.equal(
    stayTitleFr(stay({ name: "The Residence", city: "Gammarth", hotel_type_id: 206, facilities: ["Beachfront"] })),
    "The Residence, Gammarth : resort en bord de mer | HighTunis",
  );
  // The town isn't repeated when the name says it, as in English.
  assert.equal(stayTitleFr(stay({ name: "The Residence Douz", city: "Douz", governorate: "kebili" })), "The Residence Douz : hôtel 5 étoiles | HighTunis");
  // French spellings of places.
  assert.equal(stayTitleFr(stay({ name: "Dar Said", city: "Sidi Bou Said" })), "Dar Said, Sidi Bou Saïd : hôtel 5 étoiles | HighTunis");
  for (const t of [stayTitleFr(stay({})), stayTitleFr(stay({ name: "Dar Said", city: "Sidi Bou Said" }))]) assert.ok(t.length <= 65, t);
});

test("a long name drops the phrase, then the place, as the English title does", () => {
  const longest = "Villa Le Domaine Djerba Piscine Chauffée sans vis à vis";
  assert.equal(stayTitleFr(stay({ name: longest, city: "Mezraya", governorate: "medenine" })), `${longest}, Mezraya | HighTunis`);
  assert.equal(
    stayTitleFr(stay({ name: "TUI BLUE Scheherazade Adults Only - All Inclusive", city: "Ouled Yaneg", governorate: "sfax" })),
    "TUI BLUE Scheherazade Adults Only - All Inclusive | HighTunis",
  );
});

test("the French description: 140 to 160 characters, the same real facts, ending with how to book", () => {
  const d = stayDescriptionFr(stay({}));
  assert.ok(inRange(d), `${d.length}: ${d}`);
  assert.match(d, /^Dar El Jeld Hotel and Spa est un hôtel 5 étoiles à Tunis, avec un spa, un hammam et un restaurant\./);
  assert.ok(d.endsWith("Réservez en ligne ou via notre conciergerie."));
  assert.doesNotMatch(d, /Luxurious|Top-Notch/);
  // The same facts as the English, in the same order.
  assert.match(stayDescription(stay({})), /with a spa, a hammam and a restaurant\./);
});

test("in a medina: 'dans la médina de Tunis'", () => {
  const d = stayDescriptionFr(
    stay({ name: "Dar Ben Gacem", kind: "dar", hotel_type_id: 216, stars: null, description: ["Dar Ben Gacem, nestled in the heart of the Medina of Tunis."] }),
  );
  assert.match(d, /^Dar Ben Gacem est une maison d'hôtes dans la médina de Tunis, avec /);
});

test("a villa is booked through the concierge only: never 'en ligne'", () => {
  const d = stayDescriptionFr(stay({ name: "Dar Rajli", kind: "home", hotel_type_id: 213, stars: null, facilities: ["Terrace", "Family rooms", "Free WiFi"] }));
  assert.ok(inRange(d), `${d.length}: ${d}`);
  assert.match(d, /^Dar Rajli est une villa à Tunis, avec une terrasse et des chambres familiales\. Tarifs et disponibilités sur demande\./);
  assert.ok(d.endsWith("Réservation via notre conciergerie."));
  assert.doesNotMatch(d, /en ligne/);
});

test("French nouns and genders from Nuitee's type", () => {
  assert.deepEqual(stayNounFr(stay({ hotel_type_id: 206 })), { word: "resort", gender: "m" });
  assert.deepEqual(stayNounFr(stay({ kind: "dar", hotel_type_id: 216 })), { word: "maison d'hôtes", gender: "f" });
  assert.deepEqual(stayNounFr(stay({ kind: "dar", hotel_type_id: 224, governorate: "kebili" })), { word: "camp de luxe dans le désert", gender: "m" });
  assert.deepEqual(stayNounFr(stay({ kind: "home", hotel_type_id: null, name: "Villa Phoenicia" })), { word: "villa", gender: "f" });
  assert.deepEqual(stayNounFr(stay({ kind: "home", hotel_type_id: null, name: "Dar Rajli" })), { word: "résidence privée", gender: "f" });
  assert.match(stayDescriptionFr(stay({ kind: "dar", hotel_type_id: 216, stars: null })), / est une maison d'hôtes /);
  assert.match(stayDescriptionFr(stay({ hotel_type_id: 206 })), / est un resort 5 étoiles /);
});

test("prepositions: à, au, aux; de, du, d'", () => {
  assert.equal(inPlace("Hammamet"), "à Hammamet");
  assert.equal(inPlace("La Marsa"), "à La Marsa");
  assert.equal(inPlace("Le Kef"), "au Kef");
  assert.equal(inPlace("Les Berges du Lac"), "aux Berges du Lac");
  assert.equal(ofPlace("Tunis"), "de Tunis");
  assert.equal(ofPlace("Le Kef"), "du Kef");
  assert.equal(ofPlace("El Jem"), "d'El Jem");
  assert.equal(ofPlace("Hammamet"), "de Hammamet");
  assert.match(stayDescriptionFr(stay({ name: "Dar Kef", city: "Le Kef", governorate: "le-kef" })), / au Kef,/);
});

test("places travellers search for, in French: Djerba, not Médenine", () => {
  const djerba = stay({ name: "Dar Rita", kind: "dar", hotel_type_id: 216, stars: null, city: "Houmt Souk", governorate: "medenine", address: null });
  assert.equal(stayTitleFr(djerba), "Dar Rita, Houmt Souk, Djerba : maison d'hôtes | HighTunis");
  assert.match(stayDescriptionFr(djerba), / à Houmt Souk, Djerba,/);
  assert.doesNotMatch(stayDescriptionFr(djerba), /Médenine/);
  assert.deepEqual(stayJsonLdFr(djerba, "").address, {
    "@type": "PostalAddress",
    addressLocality: "Houmt Souk",
    addressRegion: "Djerba",
    addressCountry: "TN",
  });
  const sbs = stayJsonLdFr(stay({ name: "Dar Said", city: "Sidi Bou Said", address: null }), "") as { address: Record<string, string> };
  assert.equal(sbs.address.addressLocality, "Sidi Bou Saïd");
});

test("every French description lands in range and no two stays share one", () => {
  const towns: [string, string][] = [["Tunis", "tunis"], ["Gammarth", "tunis"], ["Houmt Souk", "medenine"], ["Douz", "kebili"], ["Hammamet", "nabeul"], ["Le Kef", "le-kef"]];
  const facilitySets = [[], ["Terrace"], ["Outdoor pool", "Garden"], ["Beachfront", "Private beach area", "Spa/wellness center", "Hammam", "Restaurant"], ["Adult only", "Infinity pool"]];
  const kinds: [SeoStay["kind"], number | null][] = [["hotel", 204], ["hotel", 206], ["dar", 208], ["dar", 216], ["dar", 224], ["home", 213], ["home", null]];
  const names = ["Dar Ya", "Le Patio de Mezraya", "Hotel Bel Azur Thalasso & Bungalows", "Villa Le Domaine Djerba Piscine Chauffée sans vis à vis"];
  const all: string[] = [];
  const titles: string[] = [];
  let n = 0;
  for (const name of names)
    for (const [city, governorate] of towns)
      for (const facilities of facilitySets)
        for (const [kind, hotel_type_id] of kinds) {
          const s = stay({ name: `${name} ${n++}`, city, governorate, facilities, kind, hotel_type_id, stars: kind === "hotel" ? 4 : null });
          const d = stayDescriptionFr(s);
          assert.ok(d.length <= 160, `${d.length}: ${d}`);
          if (facilities.length && !/Villa Le Domaine/.test(name)) assert.ok(inRange(d), `${d.length}: ${d}`);
          assert.doesNotMatch(d, / (a|an|the|with|and|is) /, `English words in: ${d}`);
          all.push(d);
          const t = stayTitleFr(s);
          if (!/Villa Le Domaine/.test(name)) assert.ok(t.length <= 70, t);
          titles.push(t);
        }
  assert.equal(new Set(all).size, all.length);
  assert.equal(new Set(titles).size, titles.length);
});

test("the admin's French title and description win; blank means generated", () => {
  const s = stay({ seo_title: "Dar El Jeld, un palais dans la médina de Tunis", seo_description: "Écrit à la main." });
  assert.equal(stayTitleFr(s), "Dar El Jeld, un palais dans la médina de Tunis | HighTunis");
  assert.equal(stayDescriptionFr(s), "Écrit à la main.");
  assert.equal(stayDescriptionFr(stay({ seo_description: "  " })), stayDescriptionFr(stay({})));
  // The English generator is untouched by the French one.
  assert.equal(stayTitle(stay({})), "Dar El Jeld Hotel and Spa, Tunis: 5-star hotel | HighTunis");
});

test("French alt texts: a French caption, else the town and the photo's number", () => {
  assert.deepEqual(photoAltsFr(stay({ photo_captions: ["pool", "", "view_surroundings"] })), [
    "Dar El Jeld Hotel and Spa : piscine",
    "Dar El Jeld Hotel and Spa, Tunis : photo 2",
    "Dar El Jeld Hotel and Spa : vue sur les environs",
  ]);
  assert.deepEqual(photoAltsFr(stay({ city: "Sidi Bou Said", photo_captions: null })).slice(0, 1), ["Dar El Jeld Hotel and Spa, Sidi Bou Saïd : photo 1"]);
  assert.equal(captionLabelFr("recepcion & lobby"), "réception et hall");
  assert.equal(captionLabelFr("hotel room"), "chambre");
  assert.equal(captionLabelFr("other"), "");
  // A category with no French word: "photo N", never English in a French alt.
  assert.equal(captionLabelFr("Rooftop_Bar_Lounge"), "");
});

test("French JSON-LD: the French URL and description, French amenities when translated, no ratings", () => {
  const s = stay({ checkin_time: "15:00", checkout_time: "12:00" });
  const ld = stayJsonLdFr(s, "https://www.hightunis.com", ["Wi-Fi gratuit", "Restaurant", "Spa et centre de bien-être", "Hammam", "Terrasse", "Bar"]) as Record<string, unknown>;
  assert.equal(ld["@type"], "Hotel");
  assert.equal(ld.url, "https://www.hightunis.com/fr/listings/dar-el-jeld-hotel-and-spa");
  assert.equal(ld.description, stayDescriptionFr(s));
  assert.deepEqual(
    (ld.amenityFeature as { name: string }[]).map((a) => a.name),
    ["Spa et centre de bien-être", "Hammam", "Restaurant", "Bar", "Terrasse", "Wi-Fi gratuit"],
  );
  assert.equal(ld.checkinTime, "15:00");
  for (const key of ["geo", "starRating", "aggregateRating", "review", "inLanguage"]) assert.equal(key in ld, false, key);
  // Not translated yet (or a list of another length): Nuitee's own names.
  const raw = stayJsonLdFr(s, "", ["Wi-Fi gratuit"]) as { amenityFeature: { name: string }[] };
  assert.equal(raw.amenityFeature[0]!.name, "Spa/wellness center");
});

test("our own estates in French", () => {
  const estate = { name: "Villa Azure", location: "Sidi Bou Said", category: "Villas", description: "Une maison blanche." };
  assert.equal(estateTitleFr(estate), "Villa Azure, Sidi Bou Saïd : villa | HighTunis");
  assert.equal(estateTitleFr({ ...estate, category: "Hotels" }), "Villa Azure, Sidi Bou Saïd : hôtel | HighTunis");
  assert.equal(estateTitleFr({ ...estate, seo_title: "Villa Azure face à la mer" }), "Villa Azure face à la mer | HighTunis");
  assert.equal(estateCategoryFr("Hotels"), "Hôtels");
  assert.equal(estateCategoryFr("Villas"), "Villas");
  assert.equal(estateCategoryFr("Chalets"), "Chalets");
  assert.equal(estateCategoryFr("Hotel"), "Hôtel");
  assert.equal(estateTitleFr({ ...estate, category: "Villa" }), "Villa Azure, Sidi Bou Saïd : villa | HighTunis");
});
