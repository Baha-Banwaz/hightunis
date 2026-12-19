import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTACT_FORM_TEXT, CONTACT_TEXT, THANK_YOU_TEXT } from "./contact.ts";
import { INQUIRY_ERRORS, inquiryErrorText } from "./inquiry.ts";
import { FORM_TEXT } from "./stay.ts";
import { frenchPlace, placeIn } from "../../hotels/labels.ts";
import { consentRecord } from "../../consent.ts";
import { localePath } from "../locales.ts";

test("the route's English errors are exactly what it always sent", () => {
  assert.deepEqual(INQUIRY_ERRORS.en, {
    rate_limited: "Too many submissions. Please try again later.",
    too_large: "Request is too large",
    invalid: "Invalid request",
    check_out: "Check-out must be after check-in",
    unknown_hotel: "Unknown hotel",
    unknown_property: "Unknown property",
    unavailable_dates: "Those dates include unavailable nights",
    failed: "We could not record your inquiry. Please try again.",
  });
});

test("English forms show the route's own text, else their fallback", () => {
  const body = { error: "Too many submissions. Please try again later.", code: "rate_limited" };
  assert.equal(inquiryErrorText("en", body, "fallback"), body.error);
  assert.equal(inquiryErrorText("en", { error: "email: Enter a valid email address", code: "field", field: "email" }, "x", { email: "E" }), "email: Enter a valid email address");
  assert.equal(inquiryErrorText("en", null, "fallback"), "fallback");
  assert.equal(inquiryErrorText("en", { error: "" }, "fallback"), "fallback");
  assert.equal(inquiryErrorText("en", "not json", "fallback"), "fallback");
});

test("French forms turn the code into French", () => {
  for (const [code, fr] of Object.entries(INQUIRY_ERRORS.fr)) {
    assert.equal(inquiryErrorText("fr", { error: "English", code }, "fallback"), fr);
    assert.ok(fr && fr !== INQUIRY_ERRORS.en[code as keyof typeof INQUIRY_ERRORS.en], code);
  }
  // A refused field shows that field's French error from the form.
  const fields = FORM_TEXT.fr.errors;
  assert.equal(inquiryErrorText("fr", { code: "field", field: "phone" }, fields.generic, fields), fields.phone);
  assert.equal(inquiryErrorText("fr", { code: "field", field: "adults" }, fields.generic, fields), fields.generic);
  assert.equal(inquiryErrorText("fr", { code: "field", field: null }, fields.generic, fields), fields.generic);
  // Unknown, missing or inherited codes never show English or crash.
  for (const body of [{ code: "nope" }, { code: "constructor" }, { code: "__proto__" }, {}, null, { error: "English only" }]) {
    assert.equal(inquiryErrorText("fr", body, "repli", {}), "repli");
  }
  assert.equal(inquiryErrorText("fr", { code: "field", field: "constructor" }, "repli", {}), "repli");
});

test("contact and thank-you words: English as before, French complete", () => {
  assert.equal(CONTACT_TEXT.en.title, "Inquire");
  assert.equal(CONTACT_TEXT.en.heading, "INQUIRE");
  assert.equal(CONTACT_FORM_TEXT.en.failed, "We could not send your inquiry. Please try again.");
  assert.equal(CONTACT_FORM_TEXT.en.send, "Send my request");
  assert.equal(THANK_YOU_TEXT.en.heading, "Thank You");
  assert.equal(THANK_YOU_TEXT.en.title, "Request received");
  const walk = (en: unknown, fr: unknown, path: string) => {
    if (typeof en === "string") {
      assert.equal(typeof fr, "string", path);
      assert.ok((fr as string).trim(), `${path} is empty in French`);
      return;
    }
    for (const key of Object.keys(en as object)) {
      walk((en as Record<string, unknown>)[key], (fr as Record<string, unknown>)[key], `${path}.${key}`);
    }
  };
  walk(CONTACT_TEXT.en, CONTACT_TEXT.fr, "CONTACT_TEXT");
  walk(CONTACT_FORM_TEXT.en, CONTACT_FORM_TEXT.fr, "CONTACT_FORM_TEXT");
  walk(THANK_YOU_TEXT.en, THANK_YOU_TEXT.fr, "THANK_YOU_TEXT");
  // The same pages in both languages, so the French links land in French.
  assert.deepEqual(
    THANK_YOU_TEXT.fr.destinations.map((d) => localePath("fr", d.href)),
    ["/fr/listings", "/blog"],
  );
  assert.equal(localePath("fr", "/thank-you"), "/fr/merci");
  assert.equal(localePath("en", "/thank-you"), "/thank-you");
});

test("the address in French says Tunisie; English is untouched", () => {
  assert.equal(placeIn("fr", "Tunisia"), "Tunisie");
  assert.equal(frenchPlace("Mahdia, Tunisia"), "Mahdia, Tunisie");
  assert.equal(placeIn("en", "Tunisia"), "Tunisia");
});

test("a French enquiry records the French consent words", () => {
  assert.match(consentRecord("fr").consent_text, /^v\d{4}-\d{2}-\d{2} fr: J'accepte que HighTunis/);
  assert.match(consentRecord("en").consent_text, /^v\d{4}-\d{2}-\d{2}: I agree that HighTunis/);
});
