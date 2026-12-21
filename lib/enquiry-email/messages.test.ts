import { test } from "node:test";
import assert from "node:assert/strict";
import { guestEmail, guestSummary, oneLine, partyText, safeLine, teamEmail, LOGO_URL, type Enquiry } from "./messages.ts";
import { ENQUIRIES } from "./fixtures.ts";

const SITE = "https://www.hightunis.com";
const ADMIN = `${SITE}/admin/inquiries?id=4b0c9a3e-1d2f-4c5b-9a8e-7f6d5c4b3a21`;

// --- team email ---------------------------------------------------------------

test("team subject: what it is about, the guest's name, and [FR] for the French site", () => {
  assert.equal(teamEmail(ENQUIRIES.contact, SITE).subject, "[HighTunis] New enquiry: Agency & Partnerships – Jane Doe");
  assert.equal(teamEmail(ENQUIRIES.hotel, SITE).subject, "[HighTunis] New enquiry: Dar El Jeld Hotel and Spa – Jane Doe");
  assert.equal(teamEmail(ENQUIRIES.estate, SITE).subject, "[HighTunis] New enquiry: Villa Mahdia – Jane Doe [FR]");
  assert.equal(teamEmail(ENQUIRIES.planner, SITE).subject, "[HighTunis] New enquiry: AI trip plan – Jane Doe [FR]");
});

test("team subject has no line breaks, whatever the guest typed", () => {
  const sneaky: Enquiry = { ...ENQUIRIES.contact, name: "Jane\r\nBcc: someone", subject: "Hi\nthere\t" };
  const { subject } = teamEmail(sneaky, SITE);
  assert.doesNotMatch(subject, /[\r\n\t]/);
  assert.equal(subject, "[HighTunis] New enquiry: Hi there – Jane Bcc: someone");
});

test("team email holds every field, the message and the Admin link, in text and HTML", () => {
  const { text, html } = teamEmail(ENQUIRIES.hotel, SITE);
  for (const part of [
    "Name: Jane Doe",
    "Email: jane@example.com",
    "Phone: +33 6 12 34 56 78",
    "Language: English",
    "Stay: Dar El Jeld Hotel and Spa (Nuitee lp4f2a1)",
    "Dates: Wed 12 May – Mon 17 May 2027 (5 nights)",
    "Guests: 2 adults, 2 children (ages 4 and 7)",
    "We would love a quiet room facing the courtyard.",
    `Open in Admin: ${ADMIN}`,
    "Reply to this email to answer Jane Doe directly.",
  ]) {
    assert.ok(text.includes(part), `text has ${part}`);
  }
  assert.ok(html.includes(`href="${ADMIN}"`));
  assert.ok(html.includes("Dar El Jeld Hotel and Spa (Nuitee lp4f2a1)"));
});

test("team email asks for a French reply on French enquiries", () => {
  assert.ok(teamEmail(ENQUIRIES.estate, SITE).text.includes("Language: French (sent from the French site: please reply in French)"));
});

test("team email for a planner request carries the whole stored plan text", () => {
  const { text } = teamEmail(ENQUIRIES.planner, SITE);
  assert.ok(text.includes("The plan:\nAI trip plan: 2027-05-12 to 2027-05-17"));
  assert.ok(text.includes("GUEST NOTES\nNo seafood please."));
  assert.ok(text.includes("Guests: 2 adults, 1 child (age 7)"));
});

test("everything the guest typed is escaped in the HTML", () => {
  const evil: Enquiry = { ...ENQUIRIES.contact, name: `<img src=x onerror="alert(1)">`, subject: "<script>x</script>", message: `</div><a href="https://bad.example">win</a>` };
  const { html } = teamEmail(evil, SITE);
  assert.doesNotMatch(html, /<script>|<img src=x|<a href="https:\/\/bad/);
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
});

// --- guest email --------------------------------------------------------------

test("guest email, English: the promise, the summary, the logo and nothing they typed", () => {
  const { subject, text, html } = guestEmail(ENQUIRIES.hotel);
  assert.equal(subject, "We've received your request – HighTunis");
  for (const part of [
    "Hello Jane Doe,",
    "one of us will reply to you personally, usually within a day.",
    "Nothing is booked or charged until we confirm it with you in writing.",
    "Your request:",
    "Stay: Dar El Jeld Hotel and Spa",
    "Dates: Wed 12 May – Mon 17 May 2027 (5 nights)",
    "Guests: 2 adults, 2 children (ages 4 and 7)",
    "To add anything, simply reply to this email.",
  ]) {
    assert.ok(text.includes(part), `text has ${part}`);
  }
  assert.ok(!text.includes("courtyard") && !html.includes("courtyard"), "their message is not repeated");
  assert.ok(!text.includes("lp4f2a1"), "no partner reference");
  assert.ok(html.includes(`<img src="${LOGO_URL}"`));
  assert.equal(html.match(/<img /g)?.length, 1, "one image: the logo, no tracking pixel");
  assert.ok(html.startsWith("<!DOCTYPE html>\n<html lang=\"en\">"));
});

test("guest email, French: French words, French dates", () => {
  const { subject, text, html } = guestEmail(ENQUIRIES.estate);
  assert.equal(subject, "Nous avons bien reçu votre demande – HighTunis");
  for (const part of [
    "Bonjour Jane Doe,",
    "un membre de notre équipe vous répondra personnellement, généralement sous 24 heures.",
    "Rien n'est réservé ni débité tant que nous ne vous l'avons pas confirmé par écrit.",
    "Votre demande :",
    "Domaine : Villa Mahdia",
    "Dates : jeu. 1 juil. – jeu. 8 juil. 2027 (7 nuits)",
    "Pour ajouter une précision, répondez simplement à cet e-mail.",
  ]) {
    assert.ok(text.includes(part), `text has ${part}`);
  }
  assert.ok(!text.includes("tard le soir"), "their message is not repeated");
  assert.ok(html.includes('<html lang="fr">'));
});

test("guest email for a plan: stays, kept experiences and transfers, add-ons; no prices, no notes", () => {
  const { text } = guestEmail(ENQUIRIES.planner);
  assert.ok(text.includes("Voyage : mer. 12 mai – lun. 17 mai 2027 (5 nuits)"));
  assert.ok(text.includes("Voyageurs : 2 adultes, 1 enfant (7 ans)"));
  assert.ok(text.includes("Hébergements :\n- Dar El Jeld Hotel and Spa, Tunis : 3 nuits à partir du mer. 12 mai\n- La Badira, Hammamet : 2 nuits à partir du sam. 15 mai"));
  assert.ok(text.includes("Activités :\n- Medina walking tour with a local guide, jeu. 13 mai"));
  assert.ok(!text.includes("Carthage"), "a removed experience is left out");
  assert.ok(text.includes("Transferts :\n- Tunis → Hammamet, sam. 15 mai"));
  assert.ok(text.includes("Transports ajoutés :\n- Accueil à l'aéroport, mer. 12 mai"));
  assert.doesNotMatch(text, /€|EUR|\d+,\d{2}/, "no prices");
  assert.ok(!text.includes("seafood"), "notes are not repeated");
});

test("contact confirmation shows a plain subject, and drops one with a link in it", () => {
  assert.deepEqual(guestSummary(ENQUIRIES.contact), [{ label: "Subject", value: "Agency & Partnerships" }]);
  const spam: Enquiry = { ...ENQUIRIES.contact, subject: "Claim your prize at win-big.example now" };
  const { text, html } = guestEmail(spam);
  assert.ok(!text.includes("win-big") && !html.includes("win-big"));
  assert.ok(text.includes("Your message to HighTunis"));
  assert.ok(!text.includes("travel agency in Lyon"), "the message is never repeated");
});

test("a name that looks like a link is not repeated to the guest", () => {
  const spam: Enquiry = { ...ENQUIRIES.hotel, name: "Visit cheap-pills.example today" };
  const { text, html } = guestEmail(spam);
  assert.ok(text.startsWith("Hello,\n"));
  assert.ok(!text.includes("cheap-pills") && !html.includes("cheap-pills"));
  // The team still sees it as typed.
  assert.ok(teamEmail(spam, SITE).text.includes("Name: Visit cheap-pills.example today"));
});

// --- helpers ------------------------------------------------------------------

test("safeLine keeps plain words and refuses links, addresses, domains and long text", () => {
  assert.equal(safeLine("  Agency &   Partnerships "), "Agency & Partnerships");
  assert.equal(safeLine("Jean-Pierre O'Neill"), "Jean-Pierre O'Neill");
  assert.equal(safeLine("J. R. Smith"), "J. R. Smith");
  for (const bad of ["see http://x.y", "www.example", "me@x.com", "shop.example", "cheap-pills.example", "a".repeat(81), "", null, undefined]) {
    assert.equal(safeLine(bad), null, String(bad));
  }
});

test("oneLine and partyText", () => {
  assert.equal(oneLine("a\r\nb\tc", 10), "a b c");
  assert.equal(oneLine("abcdefghijkl", 5), "abcd…");
  assert.equal(partyText("en", 1, []), "1 adult");
  assert.equal(partyText("en", 2, [0]), "2 adults, 1 child (age under 1)");
  assert.equal(partyText("fr", 1, [1, 5]), "1 adulte, 2 enfants (1 an et 5 ans)");
});
