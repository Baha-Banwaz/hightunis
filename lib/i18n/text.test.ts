import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME_TEXT } from "./text/home.ts";
import { ABOUT_TEXT } from "./text/about.ts";
import { SERVICES_TEXT } from "./text/services.ts";
import { SITE_TEXT } from "./text/shell.ts";
import { formatEur, formatEurCents } from "./format.ts";

const FRENCH_DESCRIPTIONS = {
  "/fr": HOME_TEXT.fr.metaDescription,
  "/fr/a-propos": ABOUT_TEXT.fr.description,
  "/fr/services": SERVICES_TEXT.fr.description,
};

test("French page descriptions are 140 to 160 characters and all different", () => {
  for (const [path, text] of Object.entries(FRENCH_DESCRIPTIONS)) {
    assert.ok(text.length >= 140 && text.length <= 160, `${path}: ${text.length} characters`);
  }
  const all = Object.values(FRENCH_DESCRIPTIONS);
  assert.equal(new Set(all).size, all.length);
});

test("the French About description is the French business summary, as in English", () => {
  assert.equal(ABOUT_TEXT.fr.description, SITE_TEXT.fr.summary);
  assert.equal(ABOUT_TEXT.en.description, SITE_TEXT.en.summary);
});

test("the French keeps the facts: 2022, Mahdia", () => {
  for (const text of [SITE_TEXT.fr.summary, ABOUT_TEXT.fr.foundedBasedText, ABOUT_TEXT.fr.og.subtitle]) {
    assert.match(text, /2022/);
    assert.match(text, /Mahdia/);
  }
});

test("prices: English unchanged, French as France writes them", () => {
  assert.equal(formatEur(240), "€240");
  assert.equal(formatEur(1234.4), "€1,234");
  assert.equal(formatEurCents(7.45), "€7.45");
  // fr-FR: a narrow no-break space before €, and between thousands.
  assert.equal(formatEur(240, "fr"), "240\u00a0€");
  assert.equal(formatEur(1234.4, "fr"), "1\u202f234\u00a0€");
  assert.equal(formatEurCents(7.45, "fr"), "7,45\u00a0€");
});
