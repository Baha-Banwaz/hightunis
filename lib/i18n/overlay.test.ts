import { test } from "node:test";
import assert from "node:assert/strict";
import { frenchEstate, frenchGuide, frenchService, frenchStay } from "./overlay.ts";

const stay = {
  slug: "dar-said",
  description: ["A 19th-century house.", "Four courtyards."],
  facilities: ["Pool", "Free WiFi"],
  seo_title: "Hand-written English title",
  seo_description: "Hand-written English description",
  guide_best_for: "Couples",
  guide_body: "The English guide.",
  guide_good_to_know: ["Steps everywhere"],
  guide_faqs: [{ q: "Q?", a: "A." }],
};

test("a stay with no French (SQL not run, or not translated) keeps its English text", () => {
  const { row, english } = frenchStay(stay, null);
  assert.deepEqual(row.description, stay.description);
  assert.deepEqual(row.facilities, stay.facilities);
  assert.equal(row.guide_body, stay.guide_body);
  assert.deepEqual([...english].sort(), ["description", "facilities", "guide"]);
});

test("English SEO overrides never reach a French page: the French template is used", () => {
  const { row } = frenchStay(stay, null);
  assert.equal(row.seo_title, null);
  assert.equal(row.seo_description, null);
  assert.equal(frenchStay(stay, { seo_title_fr: "Titre" }).row.seo_title, "Titre");
});

test("French text wins where it exists", () => {
  const { row, english } = frenchStay(stay, {
    description_fr: ["Une maison du XIXe siècle.", "Quatre cours."],
    facilities_fr: ["Piscine", "Wi-Fi gratuit"],
    guide_body_fr: "Le guide en français.",
    guide_best_for_fr: "Couples",
    guide_faqs_fr: [{ q: "Q ?", a: "R." }],
  });
  assert.deepEqual(row.description, ["Une maison du XIXe siècle.", "Quatre cours."]);
  assert.deepEqual(row.facilities, ["Piscine", "Wi-Fi gratuit"]);
  assert.equal(row.guide_body, "Le guide en français.");
  assert.deepEqual(row.guide_faqs, [{ q: "Q ?", a: "R." }]);
  // The French guide has no "good to know" list yet: none, rather than the English one.
  assert.equal(row.guide_good_to_know, null);
  assert.equal(english.size, 0);
});

test("facilities in French of another length are not trusted", () => {
  const { row, english } = frenchStay(stay, { facilities_fr: ["Piscine"] });
  assert.deepEqual(row.facilities, stay.facilities);
  assert.ok(english.has("facilities"));
});

test("empty French values count as missing", () => {
  const { row, english } = frenchStay(stay, { description_fr: [], guide_body_fr: "  " });
  assert.deepEqual(row.description, stay.description);
  assert.equal(row.guide_body, stay.guide_body);
  assert.ok(english.has("description") && english.has("guide"));
});

test("a stay without a guide is not marked as having an English guide", () => {
  const { english } = frenchStay({ ...stay, guide_body: null, description: null, facilities: [] }, null);
  assert.equal(english.size, 0);
});

const guide = { slug: "where-to-stay-in-tunis", title: "Where to stay in Tunis", heading: "Where to stay in Tunis", meta_description: "English meta", body: "English body", faqs: [{ q: "Q", a: "A" }] };

test("a guide is French only with a French body", () => {
  assert.deepEqual(frenchGuide(guide, { title_fr: "Où loger à Tunis" }), { guide, english: true });
  const { guide: fr, english } = frenchGuide(guide, { title_fr: "Où loger à Tunis", body_fr: "Corps", meta_description_fr: "Méta" });
  assert.equal(english, false);
  assert.equal(fr.title, "Où loger à Tunis");
  assert.equal(fr.heading, "Où loger à Tunis");
  assert.equal(fr.body, "Corps");
  assert.equal(fr.meta_description, "Méta");
  assert.deepEqual(fr.faqs, []);
});

test("services and estates fall back field by field", () => {
  const s = frenchService({ id: "1", title: "Brand Strategy", description: "English" }, { title_fr: "Stratégie de marque" });
  assert.equal(s.service.title, "Stratégie de marque");
  assert.equal(s.service.description, "English");
  assert.deepEqual([...s.english], ["description"]);
  const e = frenchEstate({ description: "English", seo_title: "T", seo_description: "D" }, null);
  assert.equal(e.estate.description, "English");
  assert.equal(e.estate.seo_title, null);
  assert.equal(e.english, true);
});
