import { test } from "node:test";
import assert from "node:assert/strict";
import { pageEntries } from "./sitemap.ts";
import { frenchSection } from "./llms.ts";
import { frenchPathOf } from "./locales.ts";
import { SITE_URL } from "../site-config.ts";

test("a page with a French twin is listed in both languages, each naming the other", () => {
  const entries = pageEntries("/about", frenchPathOf("/about"), { changeFrequency: "weekly", priority: 0.8 });
  const languages = { en: `${SITE_URL}/about`, fr: `${SITE_URL}/fr/a-propos`, "x-default": `${SITE_URL}/about` };
  assert.deepEqual(entries, [
    { url: `${SITE_URL}/about`, changeFrequency: "weekly", priority: 0.8, alternates: { languages } },
    { url: `${SITE_URL}/fr/a-propos`, changeFrequency: "weekly", priority: 0.8, alternates: { languages } },
  ]);
});

test("the home page keeps its URL; stays keep their slug in French", () => {
  const [en, fr] = pageEntries("", frenchPathOf("/"), { priority: 1 });
  assert.equal(en!.url, SITE_URL);
  assert.equal(fr!.url, `${SITE_URL}/fr`);
  assert.equal(en!.alternates!.languages!["x-default"], SITE_URL);
  const stay = pageEntries("/listings/dar-el-jeld", frenchPathOf("/listings/dar-el-jeld"), {});
  assert.deepEqual(stay.map((e) => e.url), [`${SITE_URL}/listings/dar-el-jeld`, `${SITE_URL}/fr/listings/dar-el-jeld`]);
  const guide = pageEntries("/guides/where-to-stay-in-tunis", frenchPathOf("/guides/where-to-stay-in-tunis"), {});
  assert.equal(guide[1]!.url, `${SITE_URL}/fr/guides/ou-loger-a-tunis`);
});

test("a page in one language is listed alone, as before", () => {
  const lastModified = "2026-12-01";
  assert.deepEqual(pageEntries("/blog/a-post", null, { lastModified, priority: 0.6 }), [
    { url: `${SITE_URL}/blog/a-post`, lastModified, priority: 0.6 },
  ]);
});

test("llms.txt: the French pages, translated guides, and what stays English", () => {
  const lines = frenchSection("https://example.test", [
    { heading: "Où loger à Tunis", description: "Une description.", path: "/fr/guides/ou-loger-a-tunis" },
  ]);
  assert.equal(lines[0], "## En français");
  for (const path of ["/fr)", "/fr/listings)", "/fr/services)", "/fr/guides)", "/fr/a-propos)", "/fr/contact)"]) {
    assert.ok(lines.some((l) => l.includes(`https://example.test${path}`)), path);
  }
  assert.ok(lines.includes("- [Où loger à Tunis](https://example.test/fr/guides/ou-loger-a-tunis) : Une description."));
  assert.ok(!lines.some((l) => l.includes("/fr/merci") || l.includes("/blog")));
  assert.equal(frenchSection("https://example.test", []).length, lines.length - 1);
});
