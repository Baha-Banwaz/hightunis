import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME_TEXT } from "./text/home.ts";
import { ABOUT_TEXT } from "./text/about.ts";
import { SERVICES_TEXT } from "./text/services.ts";
import { SITE_TEXT } from "./text/shell.ts";
import { formatEur, formatEurCents } from "./format.ts";
import { CONSENT_TEXT, DATE_TEXT, FORM_TEXT, LISTINGS_TEXT, STAY_TEXT } from "./text/stay.ts";
import { GUIDES_TEXT } from "./text/guides.ts";
import { CONTACT_CONSENT_TEXT, CONTACT_CONSENT_TEXT_FR } from "../consent.ts";
import { CONTACT_TEXT } from "./text/contact.ts";

const FRENCH_DESCRIPTIONS = {
  "/fr": HOME_TEXT.fr.metaDescription,
  "/fr/a-propos": ABOUT_TEXT.fr.description,
  "/fr/services": SERVICES_TEXT.fr.description,
  "/fr/listings": LISTINGS_TEXT.fr.description,
  "/fr/guides": GUIDES_TEXT.fr.description,
  "/fr/contact": CONTACT_TEXT.fr.description,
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

test("the consent line, put back together, is exactly the text stored with the enquiry", () => {
  const whole = (c: (typeof CONSENT_TEXT)["en"]) => `${c.lead} ${c.and} ${c.link}${c.after}`;
  assert.equal(whole(CONSENT_TEXT.en), CONTACT_CONSENT_TEXT);
  assert.equal(whole(CONSENT_TEXT.fr), CONTACT_CONSENT_TEXT_FR);
});

test("stay page words: English as before, French with French times", () => {
  assert.equal(STAY_TEXT.en.times("15:00", "12:00"), "Check-in from 15:00, check-out until 12:00");
  assert.equal(STAY_TEXT.en.times(null, "12:00"), "Check-out until 12:00");
  assert.equal(STAY_TEXT.fr.times("15:00", "12:00"), "Arrivée à partir de 15h00, départ jusqu'à 12h00");
  assert.equal(STAY_TEXT.fr.times(null, "11:00"), "Départ jusqu'à 11h00");
  assert.equal(STAY_TEXT.en.about("dar"), "About the house");
  assert.equal(FORM_TEXT.fr.checkIn, "Arrivée");
  assert.equal(DATE_TEXT.en.short.join(" "), DATE_TEXT.en.months.map((m) => m.slice(0, 3)).join(" "));
});
