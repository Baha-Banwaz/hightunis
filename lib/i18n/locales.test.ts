import { test } from "node:test";
import assert from "node:assert/strict";
import { englishPathOf, frenchPathOf, localeOf, localePath, pagePair, switchPath } from "./locales.ts";

test("localeOf: /fr and below are French, everything else English", () => {
  assert.equal(localeOf("/fr"), "fr");
  assert.equal(localeOf("/fr/"), "fr");
  assert.equal(localeOf("/fr/listings/x"), "fr");
  assert.equal(localeOf("/friends"), "en");
  assert.equal(localeOf("/"), "en");
  assert.equal(localeOf(null), "en");
});

test("frenchPathOf: fixed pages, stays and guides", () => {
  assert.equal(frenchPathOf("/"), "/fr");
  assert.equal(frenchPathOf("/index"), "/fr");
  assert.equal(frenchPathOf("/about"), "/fr/a-propos");
  assert.equal(frenchPathOf("/services/"), "/fr/services");
  assert.equal(frenchPathOf("/contact"), "/fr/contact");
  assert.equal(frenchPathOf("/thank-you"), "/fr/merci");
  assert.equal(frenchPathOf("/listings/dar-el-jeld-hotel-and-spa"), "/fr/listings/dar-el-jeld-hotel-and-spa");
  assert.equal(frenchPathOf("/guides/where-to-stay-in-tunis"), "/fr/guides/ou-loger-a-tunis");
  assert.equal(frenchPathOf("/guides/where-to-stay-in-djerba"), "/fr/guides/ou-loger-a-djerba");
  assert.equal(frenchPathOf("/blog"), null);
  assert.equal(frenchPathOf("/blog/some-post"), null);
  assert.equal(frenchPathOf("/privacy"), null);
});

test("englishPathOf is the inverse", () => {
  for (const en of ["/", "/listings", "/listings/four-seasons-hotel-tunis", "/guides", "/guides/where-to-stay-in-tunis", "/about", "/services", "/contact", "/thank-you"]) {
    assert.equal(englishPathOf(frenchPathOf(en)!), en);
  }
  assert.equal(englishPathOf("/fr/nothing-here"), null);
});

test("localePath keeps English links in English and maps them in French", () => {
  assert.equal(localePath("en", "/about"), "/about");
  assert.equal(localePath("fr", "/about"), "/fr/a-propos");
  assert.equal(localePath("fr", "/listings?region=tunis"), "/fr/listings?region=tunis");
  assert.equal(localePath("fr", "/contact?subject=Brand%20strategy"), "/fr/contact?subject=Brand%20strategy");
  assert.equal(localePath("fr", "/blog"), "/blog");
  assert.equal(localePath("fr", "https://example.com"), "https://example.com");
});

test("switchPath lands on the same page, or the other language's home", () => {
  assert.equal(switchPath("/listings/x", "fr"), "/fr/listings/x");
  assert.equal(switchPath("/fr/listings/x", "en"), "/listings/x");
  assert.equal(switchPath("/fr/guides/ou-loger-a-djerba", "en"), "/guides/where-to-stay-in-djerba");
  assert.equal(switchPath("/blog/post", "fr"), "/fr");
  assert.equal(switchPath("/fr/unknown", "en"), "/");
  assert.equal(switchPath("/about", "en"), "/about");
});

test("pagePair gives both addresses from either side, or null", () => {
  assert.deepEqual(pagePair("/about"), { en: "/about", fr: "/fr/a-propos" });
  assert.deepEqual(pagePair("/fr/a-propos"), { en: "/about", fr: "/fr/a-propos" });
  assert.deepEqual(pagePair("/"), { en: "/", fr: "/fr" });
  assert.equal(pagePair("/blog"), null);
});
