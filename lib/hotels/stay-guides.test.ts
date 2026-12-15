import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  GUIDE_SEO_DESCRIPTIONS,
  TOP10_GUIDE_SLUGS,
  guideBlocks,
  guideFaqJsonLd,
  guideFaqs,
  guideSeedUpdate,
  guideSpans,
  parseGuides,
  stayGuide,
} from "./stay-guides.ts";
import { TOP10_WRITEUPS_MD } from "./stay-guides-source.ts";

const guides = parseGuides(TOP10_WRITEUPS_MD);

test("the write-ups give exactly the ten stays, in order, each complete", () => {
  assert.deepEqual([...guides.keys()], [...TOP10_GUIDE_SLUGS]);
  for (const g of guides.values()) {
    assert.ok(g.bestFor.length > 20, `${g.slug}: best for`);
    assert.ok(g.body.length > 400, `${g.slug}: body`);
    assert.ok(g.goodToKnow.length >= 2, `${g.slug}: good to know`);
    assert.equal(g.faqs.length, 4, `${g.slug}: four FAQs`);
    for (const f of g.faqs) assert.ok(f.q.endsWith("?") && f.a.length > 1, `${g.slug}: ${f.q}`);
  }
});

test("every text is the approved wording, word for word", () => {
  for (const g of guides.values()) {
    assert.ok(TOP10_WRITEUPS_MD.includes(`**Best for:** ${g.bestFor}\n`), `${g.slug}: best for`);
    assert.ok(TOP10_WRITEUPS_MD.includes(`\n${g.body}\n`), `${g.slug}: body`);
    assert.ok(TOP10_WRITEUPS_MD.includes(`**Good to know**\n\n${g.goodToKnow.map((s) => `- ${s}`).join("\n")}\n`), `${g.slug}: good to know`);
    assert.ok(TOP10_WRITEUPS_MD.includes(`**FAQs**\n\n${g.faqs.map((f) => `- **${f.q}** ${f.a}`).join("\n")}\n`), `${g.slug}: FAQs`);
  }
});

test("the intro sections and the checklist are not part of any guide", () => {
  const all = [...guides.values()].map((g) => [g.bestFor, g.body, ...g.goodToKnow, ...g.faqs.flatMap((f) => [f.q, f.a])].join("\n")).join("\n");
  for (const s of ["How these were picked", "Before this goes live", "| # | Stay |", "Every fact here comes from public sources", "---"]) {
    assert.ok(!all.includes(s), s);
  }
  // A body is its own section's text only: Dar El Jeld's never runs into The Residence.
  assert.ok(!guides.get("dar-el-jeld-hotel-and-spa")!.body.includes("The Residence"));
  assert.ok(guides.get("dar-el-jeld-hotel-and-spa")!.body.startsWith("Most people know the name Dar El Jeld"));
  assert.ok(guides.get("dar-el-jeld-hotel-and-spa")!.body.endsWith("after a day of walking the souks."));
});

test("the meta descriptions: 140-160 characters, one per stay, ending the same way", () => {
  assert.deepEqual(Object.keys(GUIDE_SEO_DESCRIPTIONS), [...TOP10_GUIDE_SLUGS]);
  const seen = new Set<string>();
  for (const [slug, d] of Object.entries(GUIDE_SEO_DESCRIPTIONS)) {
    assert.ok(d.length >= 140 && d.length <= 160, `${slug}: ${d.length}`);
    assert.ok(d.endsWith(" Book online or through our concierge."), slug);
    assert.ok(!seen.has(d), slug);
    seen.add(d);
  }
});

test("the rollback empties only the seeded descriptions, each one exactly", () => {
  const rollback = readFileSync(new URL("../../supabase-phase13-stay-guides-ROLLBACK.sql", import.meta.url), "utf8");
  for (const [slug, d] of Object.entries(GUIDE_SEO_DESCRIPTIONS)) {
    assert.ok(rollback.includes(`('${slug}', $seo$${d}$seo$)`), slug);
  }
});

test("the seed fills only empty fields, so a second run changes nothing", () => {
  const g = guides.get("dar-said")!;
  const seo = GUIDE_SEO_DESCRIPTIONS["dar-said"];

  const first = guideSeedUpdate({ slug: "dar-said" }, g, seo);
  assert.deepEqual(Object.keys(first).sort(), ["guide_best_for", "guide_body", "guide_faqs", "guide_good_to_know", "seo_description"]);
  assert.equal(first.guide_body, g.body);

  // The row as the first run left it.
  assert.deepEqual(guideSeedUpdate({ slug: "dar-said", ...first }, g, seo), {});

  // Edited in the admin since: kept. Only what is still empty is filled.
  const edited = { slug: "dar-said", guide_body: "Our own text.", seo_description: "Custom.", guide_good_to_know: [" "], guide_faqs: [{ q: "Q?", a: "" }] };
  assert.deepEqual(Object.keys(guideSeedUpdate(edited, g, seo)).sort(), ["guide_best_for", "guide_faqs", "guide_good_to_know"]);
});

test("stayGuide: none without a body; trimmed texts and complete FAQs only", () => {
  assert.equal(stayGuide({}), null);
  assert.equal(stayGuide({ guide_body: "  \n ", guide_best_for: "Couples" }), null);
  assert.deepEqual(
    stayGuide({
      guide_body: " Text.\r\n",
      guide_best_for: " Couples. ",
      guide_good_to_know: [" One ", "", "Two"],
      guide_faqs: [{ q: " Pool? ", a: " No. " }, { q: "Lift?" }, null, "x"],
    }),
    { bestFor: "Couples.", body: "Text.", goodToKnow: ["One", "Two"], faqs: [{ q: "Pool?", a: "No." }] },
  );
  assert.deepEqual(guideFaqs({ q: "a", a: "b" }), []);
});

test("the body's markdown: paragraphs, lists, headings, bold and safe links", () => {
  assert.deepEqual(guideBlocks("First line\nsame paragraph.\n\n- one\n- **two**\n\n## Rooms\n\nLast."), [
    { type: "p", spans: [{ text: "First line same paragraph." }] },
    { type: "ul", items: [[{ text: "one" }], [{ text: "two", bold: true }]] },
    { type: "h", text: "Rooms" },
    { type: "p", spans: [{ text: "Last." }] },
  ]);
  assert.deepEqual(guideSpans("See [the map](https://example.com/a) or [ours](/listings)."), [
    { text: "See " },
    { text: "the map", href: "https://example.com/a" },
    { text: " or " },
    { text: "ours", href: "/listings" },
    { text: "." },
  ]);
  // Anything that is not https or a path on the site stays plain text.
  for (const bad of ["[x](javascript:alert(1))", "[x](http://example.com)", "[x](//evil.example)", "<b>x</b>"]) {
    assert.ok(guideSpans(bad).every((s) => !s.href || s.href.startsWith("https://") || /^\/[^/]/.test(s.href)), bad);
  }
  assert.deepEqual(guideSpans("[x](javascript:alert(1))"), [{ text: "[x](javascript:alert(1))" }]);

  // The ten bodies are plain paragraphs.
  for (const g of guides.values()) assert.ok(guideBlocks(g.body).every((b) => b.type === "p" && b.spans.every((s) => !s.href)), g.slug);
});

test("FAQPage data carries the shown questions and answers, word for word", () => {
  assert.equal(guideFaqJsonLd([]), null);
  for (const g of guides.values()) {
    // Shown as plain text on the page: no markdown left in them.
    for (const f of g.faqs) assert.ok(!/\*\*|\]\(/.test(f.q + f.a), `${g.slug}: ${f.q}`);
    const data = guideFaqJsonLd(stayGuide({ guide_body: g.body, guide_faqs: g.faqs })!.faqs)!;
    assert.equal(data["@type"], "FAQPage");
    assert.deepEqual(
      data.mainEntity.map((q) => [q["@type"], q.name, q.acceptedAnswer["@type"], q.acceptedAnswer.text]),
      g.faqs.map((f) => ["Question", f.q, "Answer", f.a]),
    );
  }
});
