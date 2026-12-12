import { test } from "node:test";
import assert from "node:assert/strict";
import { placeLine } from "./place.ts";

test("placeLine never repeats the place", () => {
  assert.equal(placeLine("Hammamet", "Hammamet"), "Hammamet");
  assert.equal(placeLine("Tozeur", "Tozeur"), "Tozeur");
  assert.equal(placeLine("hammamet ", "Hammamet"), "Hammamet");
  assert.equal(placeLine("Sidi Bou Said", "Tunis & Sidi Bou Said"), "Tunis & Sidi Bou Said");
  assert.equal(placeLine("Kébili", "Kebili"), "Kebili");
});

test("placeLine joins a town and its wider place", () => {
  assert.equal(placeLine("Gammarth", "Tunis"), "Gammarth, Tunis");
  assert.equal(placeLine("Djerba Midun", "Médenine"), "Djerba Midun, Médenine");
  // A town whose name contains the place says enough by itself.
  assert.equal(placeLine("Sousse Medina", "Sousse"), "Sousse Medina");
  // A place that only shares letters is not a repeat.
  assert.equal(placeLine("Tunisia Gardens", "Tunis"), "Tunisia Gardens, Tunis");
});

test("placeLine with a missing half", () => {
  assert.equal(placeLine(null, "Mahdia"), "Mahdia");
  assert.equal(placeLine("Douz", ""), "Douz");
  assert.equal(placeLine(undefined, undefined), "");
});
