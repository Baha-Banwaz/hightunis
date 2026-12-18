import { test } from "node:test";
import assert from "node:assert/strict";
import { REGION_GUIDES_MD } from "./region-guides-source.ts";
import {
  REGION_GUIDE_SLUGS,
  guideArticleJsonLd,
  guideBodyBlocks,
  guideForRegion,
  guideForStay,
  guideItemListJsonLd,
  guidePageUrls,
  guideStayLinks,
  guideUrl,
  localHref,
  stayLinksIn,
  parseRegionGuides,
  regionGuideFromRow,
} from "./region-guides.ts";
import { guideFaqJsonLd } from "../hotels/stay-guides.ts";

const guides = parseRegionGuides(REGION_GUIDES_MD);
const [tunis, djerba] = guides;
const SITE = "https://www.hightunis.com";

test("the file gives the two guides, with their approved title, description and heading", () => {
  assert.deepEqual(guides.map((g) => g.slug), [...REGION_GUIDE_SLUGS]);
  assert.equal(tunis!.title, "Where to Stay in Tunis: Medina, Sidi Bou Said, La Marsa or Gammarth | HighTunis");
  assert.equal(
    tunis!.meta_description,
    "The four best areas to stay in Tunis compared: the old medina, Sidi Bou Said, La Marsa and Gammarth, with the hotels and dars we'd pick in each.",
  );
  assert.equal(tunis!.heading, "Where to stay in Tunis: medina, Sidi Bou Said, La Marsa or Gammarth");
  assert.equal(djerba!.title, "Where to Stay in Djerba: Beach Hotels, Houmt Souk or Erriadh | HighTunis");
  assert.equal(
    djerba!.meta_description,
    "Where to stay in Djerba, area by area: the east coast beach hotels, the old town of Houmt Souk, artsy Erriadh and quiet Aghir, with the stays we'd pick in each.",
  );
  assert.equal(djerba!.heading, "Where to stay in Djerba: beach zone, Houmt Souk or Erriadh");
  for (const g of guides) assert.equal(g.published_at, "2026-12-15");
});

test("the body and FAQs are the approved words, from the first section to the FAQs", () => {
  for (const g of guides) {
    assert.ok(REGION_GUIDES_MD.includes(`\n${g.body}\n\n## FAQs\n\n${g.faqs.map((f) => `- **${f.q}** ${f.a}`).join("\n")}\n`), g.slug);
    assert.ok(g.body.startsWith("## The short answer"), g.slug);
    assert.equal(g.faqs.length, 5, g.slug);
  }
  assert.ok(tunis!.body.endsWith("For a day of sightseeing, a private driver is the most comfortable option. Ask us."));
  assert.ok(djerba!.body.endsWith("the pottery village of Guellala, and a sunset on the beach."));
});

test("the intro and the checklist are left out", () => {
  const all = guides.map((g) => [g.title, g.heading, g.meta_description, g.body, ...g.faqs.flatMap((f) => [f.q, f.a])].join("\n")).join("\n");
  for (const s of ["About these two pages", "Suggested URLs", "Before this goes live", "@baha", "Step 3d", "Page title", "Meta description", "\n---"]) {
    assert.ok(!all.includes(s), s);
  }
});

test("tables become rows of cells; sections get ids; 'Where to stay' is a sub-heading", () => {
  const blocks = guideBodyBlocks(tunis!.body);
  const table = blocks.find((b) => b.type === "table");
  assert.ok(table && table.type === "table");
  assert.deepEqual(table.head.map((c) => c.map((s) => s.text).join("")), ["Area", "Best for", "Feel", "Beach", "Getting around"]);
  assert.equal(table.rows.length, 4);
  assert.deepEqual(table.rows[0]!.map((c) => c.map((s) => s.text).join("")), [
    "The medina",
    "History, food, first-timers",
    "Busy by day, quiet at night",
    "No",
    "On foot; taxis to the coast",
  ]);
  const dTable = guideBodyBlocks(djerba!.body).find((b) => b.type === "table");
  assert.ok(dTable && dTable.type === "table" && dTable.rows.length === 5 && dTable.head.length === 4);

  const h2 = blocks.filter((b) => b.type === "h2");
  assert.deepEqual(h2.map((b) => b.type === "h2" && b.id), [
    "the-short-answer",
    "the-four-areas-at-a-glance",
    "the-medina-for-history-and-atmosphere",
    "sidi-bou-said-for-views-and-romance",
    "la-marsa-for-living-like-a-local",
    "gammarth-for-resorts-spa-and-golf",
    "getting-around",
  ]);
  assert.equal(blocks.filter((b) => b.type === "h3" && b.text === "Where to stay").length, 4);
  // A paragraph that starts in bold stays a paragraph.
  assert.ok(blocks.some((b) => b.type === "p" && b.spans[0]?.bold && b.spans[0].text === "The downside:"));
});

test("stay links stay on the site and are all found, each once", () => {
  assert.equal(localHref("https://www.hightunis.com/listings/dar-said"), "/listings/dar-said");
  assert.equal(localHref("https://hightunis.com/"), "/");
  assert.equal(localHref("https://example.com/x"), "https://example.com/x");
  assert.equal(localHref("https://www.hightunis.com.evil.example/x"), "https://www.hightunis.com.evil.example/x");

  const inSource = [...REGION_GUIDES_MD.matchAll(/\]\(https:\/\/www\.hightunis\.com\/listings\/([a-z0-9-]+)\)/g)].map((m) => m[1]);
  const found = guides.flatMap((g) => guideStayLinks(g.body).map((l) => l.slug));
  assert.deepEqual(found, inSource);
  assert.equal(guideStayLinks(tunis!.body).length, 16);
  assert.equal(guideStayLinks(djerba!.body).length, 17);
  assert.deepEqual(guideStayLinks(tunis!.body)[0], { slug: "dar-el-jeld-hotel-and-spa", name: "Dar El Jeld Hotel and Spa" });
  // No link in the rendered blocks points back to the absolute site URL.
  for (const g of guides) {
    const hrefs = guideBodyBlocks(g.body).flatMap((b) => (b.type === "ul" ? b.items.flat() : b.type === "p" ? b.spans : [])).flatMap((s) => (s.href ? [s.href] : []));
    assert.ok(hrefs.length > 0 && hrefs.every((h) => h.startsWith("/listings/")), g.slug);
  }
});

test("structured data: Article without an author, the stays as an ItemList, the FAQs word for word", () => {
  const article = guideArticleJsonLd(tunis!, SITE);
  assert.equal(article["@type"], "Article");
  assert.equal(article.headline, tunis!.heading);
  assert.equal(article.description, tunis!.meta_description);
  assert.equal(article.datePublished, "2026-12-15");
  assert.deepEqual(article.publisher, { "@id": `${SITE}/#business` });
  assert.equal(article.mainEntityOfPage["@id"], `${SITE}/guides/where-to-stay-in-tunis`);
  assert.ok(!("author" in article));

  const list = guideItemListJsonLd(djerba!, SITE)!;
  assert.equal(list.itemListElement.length, 17);
  assert.deepEqual(list.itemListElement[0], {
    "@type": "ListItem",
    position: 1,
    url: `${SITE}/listings/iberostar-waves-mehari-djerba`,
    name: "Iberostar Waves Mehari Djerba",
  });

  const faq = guideFaqJsonLd(djerba!.faqs)!;
  assert.deepEqual(
    faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]),
    djerba!.faqs.map((f) => [f.q, f.a]),
  );
  for (const g of guides) for (const f of g.faqs) assert.ok(!/\*\*|\]\(/.test(f.q + f.a), f.q);
});

test("a row from the table: texts trimmed, FAQs complete, dates kept", () => {
  assert.equal(regionGuideFromRow({ slug: "x", body: " " }), null);
  const g = regionGuideFromRow({
    slug: "where-to-stay-in-tunis",
    title: " T ",
    heading: "",
    meta_description: "M",
    body: "## A\r\n\r\nB",
    faqs: [{ q: "Q?", a: "A." }, { q: "", a: "x" }],
    published_at: "2026-12-15",
    updated_at: "2026-12-16T10:00:00+00:00",
  })!;
  assert.deepEqual(g, {
    slug: "where-to-stay-in-tunis",
    title: "T",
    heading: "T",
    meta_description: "M",
    body: "## A\n\nB",
    faqs: [{ q: "Q?", a: "A." }],
    published_at: "2026-12-15",
    updated_at: "2026-12-16T10:00:00+00:00",
  });
});

test("which guide a stay or a /listings region gets", () => {
  assert.equal(guideForRegion("tunis"), "where-to-stay-in-tunis");
  assert.equal(guideForRegion("medenine"), "where-to-stay-in-djerba");
  assert.equal(guideForRegion("nabeul"), null);
  assert.equal(guideForRegion(null), null);
  for (const town of ["Tunis", "Sidi Bou Said", "La Marsa", "Gammarth", "Carthage"]) {
    assert.equal(guideForStay(town, "tunis"), "where-to-stay-in-tunis", town);
  }
  for (const town of ["Houmt Souk", "Midoun", "Djerba Midun", "Taguermess", "Erriadh", "Aghir", "Mezraya", "Djerba"]) {
    assert.equal(guideForStay(town, "medenine"), "where-to-stay-in-djerba", town);
  }
  // Médenine on the mainland, and Tunis by name in another governorate.
  for (const town of ["Zarzis", "Tujan", "Medenine"]) assert.equal(guideForStay(town, "medenine"), null, town);
  assert.equal(guideForStay("Tunis", "ariana"), null);
  assert.equal(guideForStay("Hammamet", "nabeul"), null);
});

test("the pages IndexNow hears about when guides are added or edited", () => {
  assert.deepEqual(guidePageUrls(SITE, []), []);
  assert.deepEqual(guidePageUrls(SITE, [...REGION_GUIDE_SLUGS]), [
    `${SITE}/guides`,
    `${SITE}/guides/where-to-stay-in-tunis`,
    `${SITE}/guides/where-to-stay-in-djerba`,
    `${SITE}/listings`,
  ]);
  // Only a translated guide's French page: the other one is not indexed yet.
  assert.deepEqual(guidePageUrls(SITE, [...REGION_GUIDE_SLUGS], ["where-to-stay-in-djerba"]), [
    `${SITE}/guides`,
    `${SITE}/guides/where-to-stay-in-tunis`,
    `${SITE}/guides/where-to-stay-in-djerba`,
    `${SITE}/listings`,
    `${SITE}/fr/guides`,
    `${SITE}/fr/guides/ou-loger-a-djerba`,
  ]);
});

test("French structured data: French addresses, inLanguage only once the text is French", () => {
  const fr = { ...tunis!, heading: "Où loger à Tunis : le guide", meta_description: "Description en français." };
  const article = guideArticleJsonLd(fr, SITE, "fr", true);
  assert.equal(article.url, `${SITE}/fr/guides/ou-loger-a-tunis`);
  assert.equal(article.mainEntityOfPage["@id"], `${SITE}/fr/guides/ou-loger-a-tunis`);
  assert.equal(article.inLanguage, "fr");
  assert.deepEqual(article.translationOfWork, { "@type": "Article", url: `${SITE}/guides/where-to-stay-in-tunis`, inLanguage: "en" });
  assert.ok(!("author" in article));

  // Still the English text on the French page: no claim about its language.
  const untranslated = guideArticleJsonLd(tunis!, SITE, "fr", false);
  assert.equal(untranslated.url, `${SITE}/fr/guides/ou-loger-a-tunis`);
  assert.ok(!("inLanguage" in untranslated) && !("translationOfWork" in untranslated));

  // English is what it always was.
  assert.ok(!("inLanguage" in guideArticleJsonLd(tunis!, SITE)));
  assert.equal(guideUrl(SITE, "where-to-stay-in-djerba", "fr"), `${SITE}/fr/guides/ou-loger-a-djerba`);

  const list = guideItemListJsonLd(djerba!, SITE, "fr")!;
  assert.equal(list.name, `Les séjours de ce guide : ${djerba!.heading}`);
  assert.equal(list.itemListElement[0]!.url, `${SITE}/fr/listings/iberostar-waves-mehari-djerba`);
  assert.equal(guideItemListJsonLd(djerba!, SITE)!.name, `Stays in this guide: ${djerba!.heading}`);
});

test("a French body's links to /fr/listings are stay links too", () => {
  assert.deepEqual(
    stayLinksIn([[{ text: "Dar Said", href: "/fr/listings/dar-said" }, { text: "Dar Said", href: "/listings/dar-said" }, { text: "x", href: "/fr/guides" }]]),
    [{ slug: "dar-said", name: "Dar Said" }],
  );
});
