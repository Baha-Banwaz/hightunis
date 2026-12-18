import { test } from "node:test";
import assert from "node:assert/strict";
import { KIND_LABELS_BY_LOCALE, RATING_LABELS, placeIn, ratingLine, stayBadge, starsLabel } from "./labels.ts";

test("English labels are as before", () => {
  assert.equal(starsLabel(5), "5-Star Hotel");
  assert.equal(starsLabel("4.5"), "4.5-Star Hotel");
  assert.equal(starsLabel(null), "Hotel");
  assert.equal(stayBadge({ kind: "dar", stars: null }), "Dar & Guest House");
  assert.equal(stayBadge({ kind: "home", stars: 4 }), "Private Residence");
  assert.equal(stayBadge({ kind: "hotel", stars: 4 }), "4-Star Hotel");
  assert.equal(ratingLine(9.2, 1956), "9.2 · 1,956 reviews");
  assert.equal(ratingLine("8", null), "8.0");
  assert.equal(ratingLine(null, 10), null);
  assert.equal(placeIn("en", "Sidi Bou Said, Tunis"), "Sidi Bou Said, Tunis");
  assert.equal(RATING_LABELS.en, "Guest rating from our booking partner");
  assert.equal(KIND_LABELS_BY_LOCALE.en.dar, "Dars & guest houses");
});

test("French labels", () => {
  assert.equal(starsLabel(5, "fr"), "Hôtel 5 étoiles");
  assert.equal(starsLabel(4.5, "fr"), "Hôtel 4,5 étoiles");
  assert.equal(starsLabel(0, "fr"), "Hôtel");
  assert.equal(stayBadge({ kind: "dar", stars: null }, "fr"), "Dar et maison d'hôtes");
  assert.equal(stayBadge({ kind: "home", stars: null }, "fr"), "Résidence privée");
  // fr-FR groups thousands with a narrow no-break space.
  assert.equal(ratingLine(9.2, 1956, "fr"), "9,2 · 1\u202f956 avis");
  assert.equal(ratingLine(8, 0, "fr"), "8,0");
  assert.equal(placeIn("fr", "Sidi Bou Said, Tunis"), "Sidi Bou Saïd, Tunis");
  assert.equal(placeIn("fr", "Medenine, Djerba"), "Médenine, Djerba");
  assert.equal(placeIn("fr", "Hammamet"), "Hammamet");
  assert.equal(RATING_LABELS.fr, "Note des voyageurs, fournie par notre partenaire de réservation");
});
