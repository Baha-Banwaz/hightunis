import { test } from "node:test";
import assert from "node:assert/strict";
import { EDITOR_COLUMNS, editorDoc, englishHash, frenchSaveProblem, isPublic } from "./french-editor.ts";
import { decide, hotelCandidate, sourceHash } from "./translate.ts";
import { adminFrenchQuerySchema, adminFrenchSchema } from "../validation.ts";

const ID = "4b0c9f8e-2d1a-4c3b-9e8f-7a6b5c4d3e2f";

const hotel = (extra: Record<string, unknown> = {}) => ({
  id: ID,
  liteapi_id: "lp1",
  slug: "dar-el-jeld-hotel-and-spa",
  name: "Dar El Jeld Hotel and Spa",
  kind: "dar",
  hotel_type_id: null,
  city: "Tunis",
  governorate: "tunis",
  stars: 5,
  address: "5 Rue Dar El Jeld",
  photos: ["https://example.com/1.jpg"],
  in_feed: true,
  hidden: false,
  description: ["A palace in the medina.", "Rooms around a courtyard."],
  facilities: ["Spa", "Restaurant", "Free WiFi"],
  seo_title: null,
  seo_description: null,
  guide_best_for: null,
  guide_body: null,
  guide_good_to_know: null,
  guide_faqs: null,
  description_fr: null,
  facilities_fr: null,
  seo_title_fr: null,
  seo_description_fr: null,
  guide_best_for_fr: null,
  guide_body_fr: null,
  guide_good_to_know_fr: null,
  guide_faqs_fr: null,
  fr_status: null,
  fr_source_hash: null,
  fr_translated_at: null,
  fr_description_source: null,
  ...extra,
});

test("the editor reads every column the fingerprint and the fields need", () => {
  for (const column of ["liteapi_id", "facilities", "guide_faqs", "facilities_fr", "fr_source_hash", "fr_description_source", "in_feed", "hidden"]) {
    assert.ok(EDITOR_COLUMNS.hotel.includes(column), column);
  }
  for (const column of ["faqs", "faqs_fr", "body_fr", "fr_status"]) assert.ok(EDITOR_COLUMNS.guide.includes(column), column);
  assert.ok(EDITOR_COLUMNS.estate.includes("published") && EDITOR_COLUMNS.service.includes("published"));
});

test("a hand-saved French stores the fingerprint the translation job compares", () => {
  const row = hotel();
  const hash = englishHash("hotel", row);
  assert.equal(hash, sourceHash(hotelCandidate(row).english));
  // Saved as reviewed with that hash: the job keeps it...
  assert.equal(decide("reviewed", hash, englishHash("hotel", row)), "keep");
  // ...until the English changes, when it is marked stale (never overwritten).
  const changed = hotel({ description: ["A palace in the medina, restored."] });
  assert.equal(decide("reviewed", hash, englishHash("hotel", changed)), "mark-stale");
  // The French columns are not part of the English it was made from.
  assert.equal(englishHash("hotel", hotel({ description_fr: ["Un palais."], fr_status: "reviewed" })), hash);
});

test("a stay's editor: French beside English, generated SEO texts as placeholders, the guide only where there is one", () => {
  const doc = editorDoc("hotel", hotel({ fr_status: "machine", fr_source_hash: "old", fr_description_source: "nuitee" }));
  assert.equal(doc.key, ID);
  assert.equal(doc.pagePath, "/fr/listings/dar-el-jeld-hotel-and-spa");
  assert.equal(doc.status, "machine");
  assert.equal(doc.descriptionSource, "nuitee");
  assert.equal(doc.englishChanged, true);
  assert.deepEqual(
    doc.fields.map((f) => f.key),
    ["description_fr", "facilities_fr", "seo_title_fr", "seo_description_fr"],
  );
  const facilities = doc.fields.find((f) => f.key === "facilities_fr")!;
  assert.equal(facilities.sameLength, true);
  assert.deepEqual(facilities.english, ["Spa", "Restaurant", "Free WiFi"]);
  const title = doc.fields.find((f) => f.key === "seo_title_fr")!;
  assert.match(title.placeholder!, /\| HighTunis$/);
  assert.match(title.placeholder!, /Dar El Jeld/);
  assert.ok(doc.fields.find((f) => f.key === "seo_description_fr")!.placeholder!.length >= 100);

  const withGuide = editorDoc("hotel", hotel({ guide_body: "Why stay here.", guide_faqs: [{ q: "Q?", a: "A." }] }));
  assert.deepEqual(
    withGuide.fields.slice(4).map((f) => f.key),
    ["guide_best_for_fr", "guide_body_fr", "guide_good_to_know_fr", "guide_faqs_fr"],
  );
  assert.deepEqual(withGuide.fields.find((f) => f.key === "guide_faqs_fr")!.english, [{ q: "Q?", a: "A." }]);
  assert.equal(withGuide.englishChanged, false, "no stored fingerprint: nothing to compare");
});

test("guides, estates and services: their own fields, keys and French pages", () => {
  const guide = editorDoc("guide", {
    slug: "where-to-stay-in-tunis",
    title: "Where to stay in Tunis | HighTunis",
    heading: "Where to stay in Tunis",
    meta_description: "Meta.",
    body: "## Areas\n\nText.",
    faqs: [],
    title_fr: "Où loger à Tunis | HighTunis",
    body_fr: "## Quartiers\n\nTexte.",
    fr_status: "reviewed",
  });
  assert.equal(guide.key, "where-to-stay-in-tunis");
  assert.equal(guide.pagePath, "/fr/guides/ou-loger-a-tunis");
  assert.deepEqual(
    guide.fields.map((f) => f.key),
    ["title_fr", "meta_description_fr", "heading_fr", "body_fr", "faqs_fr"],
  );
  assert.equal(guide.fields[0]!.value, "Où loger à Tunis | HighTunis");
  assert.equal(guide.status, "reviewed");

  const estate = editorDoc("estate", { id: ID, slug: "villa-x", name: "Villa X", location: "Hammamet", category: "Villas", description: "A villa.", published: true });
  assert.equal(estate.pagePath, "/fr/listings/villa-x");
  assert.deepEqual(estate.fields.map((f) => f.key), ["description_fr", "seo_title_fr", "seo_description_fr"]);
  assert.match(estate.fields[1]!.placeholder!, /^Villa X, Hammamet : villa \| HighTunis$/);

  const service = editorDoc("service", { id: ID, title: "Airport transfers", description: "We meet you.", published: true, title_fr: "Transferts" });
  assert.equal(service.pagePath, "/fr/services");
  assert.equal(service.status, null);
  assert.deepEqual(service.fields.map((f) => [f.key, f.value]), [["title_fr", "Transferts"], ["description_fr", null]]);
});

test("the facilities must line up with the English, or be left empty", () => {
  const row = hotel();
  assert.equal(frenchSaveProblem("hotel", row, { facilities_fr: ["Spa", "Restaurant", "Wi-Fi gratuit"] }), null);
  assert.equal(frenchSaveProblem("hotel", row, { facilities_fr: null }), null);
  assert.match(frenchSaveProblem("hotel", row, { facilities_fr: ["Spa", "Restaurant"] })!, /3, not 2/);
});

test("only a public page is worth telling IndexNow about", () => {
  assert.equal(isPublic("hotel", { in_feed: true, hidden: false }), true);
  assert.equal(isPublic("hotel", { in_feed: true, hidden: true }), false);
  assert.equal(isPublic("hotel", { in_feed: false, hidden: false }), false);
  assert.equal(isPublic("estate", { published: false }), false);
  assert.equal(isPublic("service", { published: true }), true);
  assert.equal(isPublic("guide", {}), true);
});

test("what Admin may save as French: cleaned, empties null, strict", () => {
  const ok = adminFrenchSchema.parse({
    entity: "hotel",
    key: ID,
    french: {
      description_fr: ["  Un palais dans la médina. ", "", "Des chambres autour d'un patio."],
      facilities_fr: ["Spa", " ", "Restaurant"],
      seo_title_fr: "  ",
      seo_description_fr: null,
      guide_best_for_fr: "",
      guide_body_fr: "Pourquoi\r\nici.",
      guide_good_to_know_fr: [],
      guide_faqs_fr: [{ q: "", a: "" }],
    },
  });
  assert.deepEqual(ok.french, {
    description_fr: ["Un palais dans la médina.", "Des chambres autour d'un patio."],
    facilities_fr: ["Spa", "Restaurant"],
    seo_title_fr: null,
    seo_description_fr: null,
    guide_best_for_fr: null,
    guide_body_fr: "Pourquoi\nici.",
    guide_good_to_know_fr: null,
    guide_faqs_fr: null,
  });

  // A half-filled question, an unknown column, a column of another table, a bad key.
  const base = { entity: "hotel", key: ID };
  const hotelFrench = {
    description_fr: [],
    facilities_fr: [],
    seo_title_fr: null,
    seo_description_fr: null,
    guide_best_for_fr: null,
    guide_body_fr: null,
    guide_good_to_know_fr: [],
  };
  assert.equal(adminFrenchSchema.safeParse({ ...base, french: { ...hotelFrench, guide_faqs_fr: [{ q: "Q ?", a: "" }] } }).success, false);
  assert.equal(adminFrenchSchema.safeParse({ ...base, french: { ...hotelFrench, guide_faqs_fr: [], fr_status: "machine" } }).success, false);
  assert.equal(adminFrenchSchema.safeParse({ ...base, french: { title_fr: "x" } }).success, false);
  // Only the fields sent: a stay without a guide sends no guide fields.
  assert.deepEqual(adminFrenchSchema.parse({ ...base, french: { seo_title_fr: " Titre " } }).french, { seo_title_fr: "Titre" });
  assert.equal(adminFrenchSchema.safeParse({ ...base, key: "dar-el-jeld", french: { ...hotelFrench, guide_faqs_fr: [] } }).success, false);
  assert.equal(adminFrenchSchema.safeParse({ ...base, french: { ...hotelFrench, guide_faqs_fr: [], seo_title_fr: "x".repeat(121) } }).success, false);

  // A guide by its slug; "translate again" by itself.
  assert.ok(
    adminFrenchSchema.safeParse({
      entity: "guide",
      key: "where-to-stay-in-tunis",
      french: { title_fr: "T", heading_fr: "H", meta_description_fr: "M", body_fr: "B", faqs_fr: [] },
    }).success,
  );
  assert.ok(adminFrenchSchema.safeParse({ entity: "guide", key: "where-to-stay-in-tunis", retranslate: true }).success);
  assert.ok(adminFrenchSchema.safeParse({ entity: "estate", key: ID, retranslate: true }).success);
  assert.equal(adminFrenchSchema.safeParse({ entity: "estate", key: ID, retranslate: false }).success, false);
  assert.equal(adminFrenchSchema.safeParse({ entity: "service", key: ID, retranslate: true, french: {} }).success, false);
  assert.equal(adminFrenchSchema.safeParse({ entity: "service", key: ID }).success, false);
  // A field's own message reaches the editor, not a bare "Invalid input".
  const half = adminFrenchSchema.safeParse({ ...base, french: { guide_faqs_fr: [{ q: "Q ?", a: "" }] } });
  assert.match(half.error!.issues[0]!.message, /Every question needs an answer/);

  assert.ok(adminFrenchQuerySchema.safeParse({ entity: "guide", key: "where-to-stay-in-djerba" }).success);
  assert.equal(adminFrenchQuerySchema.safeParse({ entity: "hotel", key: "../etc" }).success, false);
  assert.equal(adminFrenchQuerySchema.safeParse({ entity: "blog", key: ID }).success, false);
});
