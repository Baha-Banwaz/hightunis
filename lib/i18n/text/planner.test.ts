import { test } from "node:test";
import assert from "node:assert/strict";
import {
  boardIn,
  ENQUIRY_TEXT,
  enquiryErrorText,
  PLAN_TEXT,
  planFormat,
  PLANNER_ERRORS,
  PLANNER_TEXT,
  plannerErrorText,
} from "./planner.ts";
import { CONCIERGE_PROMPT, turnContext } from "../../planner/prompt.ts";
import { consentRecord, CONTACT_CONSENT_TEXT, CONTACT_CONSENT_TEXT_FR, CONTACT_CONSENT_VERSION } from "../../consent.ts";
import { interestWords } from "../../planner/experiences.ts";

const NBSP = "\u00a0";
const NNBSP = "\u202f";

test("English errors are word for word what the planner said before", () => {
  assert.deepEqual(PLANNER_ERRORS.en, {
    rate_limited: "You've planned a lot this hour. Please try again a little later, or write to us directly.",
    unavailable: "The planner is not available right now.",
    too_large: "Request is too large",
    invalid: "Invalid request",
    empty: "Tell us a little about your trip",
    too_long: "Please keep it under 2,000 characters",
    session_full: "This conversation is getting long. Start a new plan, or request this one and we'll take it from here.",
    busy: "Our concierge is very busy at the moment. Please try again in a minute.",
    failed: "Something went wrong on our side. Please try again.",
    slow: "This is taking longer than it should. Please try again, perhaps with one destination at a time.",
    stopped: "Stopped.",
    refusal: "I'm not able to help with that request. Please try describing your trip differently.",
    cut_short: "The reply was cut short. Please try again.",
    slow_round: "This is taking longer than it should. Please try again.",
    unfinished: "I could not finish this plan in one go. Try asking for one part of the trip at a time.",
    generic: "Something went wrong. Please try again.",
    interrupted: "The connection was interrupted. Please try again.",
    offline: "You seem to be offline. Please check your connection.",
  });
});

test("an error code is shown in the page's language; an unknown code keeps the server's words", () => {
  assert.equal(plannerErrorText("fr", "rate_limited", "anything"), PLANNER_ERRORS.fr.rate_limited);
  assert.equal(plannerErrorText("en", "session_full", undefined), PLANNER_ERRORS.en.session_full);
  assert.equal(plannerErrorText("fr", "something_new", "Server words"), "Server words");
  assert.equal(plannerErrorText("fr", undefined, undefined), PLANNER_ERRORS.fr.generic);
  // Not a key of the table, even though every object has it.
  assert.equal(plannerErrorText("fr", "toString", "Server words"), "Server words");
});

test("every French error, and the French chat words, are filled in and differ from the English", () => {
  for (const [code, words] of Object.entries(PLANNER_ERRORS.fr)) {
    assert.ok(words.length > 3, code);
    if (code !== "stopped") assert.notEqual(words, PLANNER_ERRORS.en[code as keyof typeof PLANNER_ERRORS.en], code);
  }
  assert.equal(PLANNER_TEXT.fr.thinking.length, PLANNER_TEXT.en.thinking.length);
  assert.equal(PLANNER_TEXT.fr.open(null), "Ouvrir le planificateur de voyage");
  assert.equal(PLANNER_TEXT.fr.open("Votre réponse est prête"), "Ouvrir le planificateur de voyage : Votre réponse est prête");
  assert.equal(PLANNER_TEXT.en.open("Your reply is ready"), "Open the trip planner: Your reply is ready");
});

test("plan words: English as before, French with French nouns", () => {
  const en = PLAN_TEXT.en;
  assert.equal(en.vehicle(1, "sedan"), "private sedan");
  assert.equal(en.vehicle(2, "van"), "2 × private van");
  assert.equal(en.forGuests(1), "for 1 guest");
  assert.equal(en.nights(3), "3 nights");
  assert.equal(
    en.pendingTransfers(2),
    "Transfers marked price on request are not in the total; HighTunis quotes them when confirming your plan.",
  );
  assert.equal(
    en.arrangesRest("€300"),
    "HighTunis arranges the rest (€300) and confirms availability and price with you before anything is booked.",
  );
  assert.equal(en.arrangesRest(null), "HighTunis arranges all of it and confirms availability and price with you before anything is booked.");

  const fr = PLAN_TEXT.fr;
  assert.equal(fr.vehicle(1, "sedan"), "berline privée");
  assert.equal(fr.vehicle(2, "van"), "2 × van privé");
  assert.equal(fr.vehicle(1, "4x4"), "4x4 privé");
  assert.equal(fr.vehicle(1, "limousine"), "véhicule privé (limousine)");
  assert.equal(fr.forGuests(1), "pour 1 voyageur");
  assert.equal(fr.forGuests(4), "pour 4 voyageurs");
  assert.equal(fr.nights(1), "1 nuit");
  assert.equal(fr.day(3), "Jour 3");
  assert.equal(fr.arrangesRest(null), "HighTunis organise l'ensemble et vous confirme disponibilités et prix avant toute réservation.");
});

test("prices, dates and hours: en-GB as before, fr-FR on the French site", () => {
  const en = planFormat("en");
  assert.equal(en.eur(240), "€240");
  assert.equal(en.eur(1234), "€1,234");
  assert.equal(en.eurExact(61), "€61");
  assert.equal(en.eurExact(60.95), "€60.95");
  assert.equal(en.shortDate("2027-05-10"), "Mon 10 May");
  assert.equal(en.longDate("2027-05-10"), "Monday 10 May");
  assert.equal(en.shortDate("not a date"), "not a date");
  assert.equal(en.hours(210), "about 3.5 h");
  assert.equal(en.hours(120), "about 2 h");
  assert.equal(en.hours(null), null);
  assert.equal(en.count(1234), "1,234");
  assert.equal(en.rating(4.9), "4.9");
  assert.equal(en.rating(5), "5.0");

  const fr = planFormat("fr");
  assert.equal(fr.eur(240), `240${NBSP}€`);
  assert.equal(fr.eur(1234), `1${NNBSP}234${NBSP}€`);
  assert.equal(fr.eurExact(60.95), `60,95${NBSP}€`);
  assert.equal(fr.shortDate("2027-05-10"), "lun. 10 mai");
  assert.equal(fr.longDate("2027-05-10"), "lundi 10 mai");
  assert.equal(fr.hours(210), "environ 3,5 h");
  assert.equal(fr.count(1234), `1${NNBSP}234`);
  assert.equal(fr.rating(4.9), "4,9");
  assert.equal(fr.rating(5), "5,0");
});

test("meal plans: the usual ones in French, anything else as the supplier wrote it", () => {
  assert.equal(boardIn("en", "Half board"), "Half board");
  assert.equal(boardIn("fr", "Half board"), "Demi-pension");
  assert.equal(boardIn("fr", "ROOM ONLY"), "Logement seul");
  assert.equal(boardIn("fr", "Bed and Breakfast"), "Petit-déjeuner inclus");
  assert.equal(boardIn("fr", "Breakfast for 2"), "Breakfast for 2");
  assert.equal(boardIn("fr", null), null);
});

test("Request this plan: English shows the server's words, French the words for the code", () => {
  const field = (f: string) => ({ error: `${f}: English`, code: "field", field: f });
  assert.equal(enquiryErrorText("en", field("email")), "email: English");
  assert.equal(enquiryErrorText("en", {}), ENQUIRY_TEXT.en.failed);
  assert.equal(enquiryErrorText("en", null), ENQUIRY_TEXT.en.failed);
  assert.equal(enquiryErrorText("fr", field("email")), "Veuillez indiquer un e-mail valide.");
  assert.equal(enquiryErrorText("fr", field("phone")), "Veuillez indiquer un numéro de téléphone valide.");
  assert.equal(enquiryErrorText("fr", field("sessionId")), "Ce programme a expiré. Veuillez recommencer.");
  assert.equal(enquiryErrorText("fr", field("addOns")), "Demande invalide.");
  assert.equal(enquiryErrorText("fr", { error: "x", code: "no_plan" }), "Il n'y a pas encore de programme à envoyer. Demandez d'abord un programme au concierge.");
  assert.equal(enquiryErrorText("fr", { error: "x", code: "rate_limited" }), "Trop d'envois. Veuillez réessayer plus tard.");
  assert.equal(enquiryErrorText("fr", { error: "Something English" }), ENQUIRY_TEXT.fr.failed);
});

test("the consent stored with a French request is the French line the guest ticked", () => {
  assert.equal(consentRecord().consent_text, `v${CONTACT_CONSENT_VERSION}: ${CONTACT_CONSENT_TEXT}`);
  assert.equal(consentRecord("en").consent_text, `v${CONTACT_CONSENT_VERSION}: ${CONTACT_CONSENT_TEXT}`);
  assert.equal(consentRecord("fr").consent_text, `v${CONTACT_CONSENT_VERSION} fr: ${CONTACT_CONSENT_TEXT_FR}`);
});

test("turn context: English unchanged, French asks for French; the cached prompt is the same for both", () => {
  const now = new Date("2026-12-18T10:00:00Z");
  const english = "[Context from HighTunis, not from the guest: today is 2026-12-18 in Tunisia.]";
  assert.equal(turnContext(now), english);
  assert.equal(turnContext(now, "en"), english);
  const french = turnContext(now, "fr");
  assert.ok(french.startsWith("[Context from HighTunis, not from the guest: today is 2026-12-18 in Tunisia. "));
  assert.match(french, /French version of the site: write your replies and the plan \(intro, day titles, activities, notes\) in French, unless the guest writes in another language\.\]$/);
  // The system prompt is not built per language.
  assert.ok(!CONCIERGE_PROMPT.includes("French"));
});

test("interest words: English as before; French matches in both languages, without accents", () => {
  assert.deepEqual(interestWords(["desert", "food", "history"]), ["desert", "food", "history"]);
  assert.deepEqual(interestWords(["Star Wars sites"]), ["star", "wars", "sites"]);
  // The old English split drops accented letters; French keeps the word.
  assert.deepEqual(interestWords(["désert"]), ["sert"]);
  const fr = (i: string[]) => new Set(interestWords(i, "fr"));
  assert.ok(fr(["désert"]).has("desert"));
  assert.ok(fr(["food"]).has("cuisine") && fr(["food"]).has("gastronomie"));
  assert.ok(fr(["Histoire et ruines romaines"]).has("history"));
  assert.ok(fr(["Histoire et ruines romaines"]).has("ruin"));
  assert.ok(fr(["plages"]).has("beach"), "a plural brings its word too");
  assert.ok(fr(["bien-être"]).has("wellness"));
  // Whole words only: "vin" in "province" brings nothing.
  assert.ok(!fr(["province"]).has("wine"));
});
