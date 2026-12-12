import { test } from "node:test";
import assert from "node:assert/strict";
import { GOVERNORATES, governorateName, governorateOf, isGovernorate } from "./governorates.ts";

test("there are Tunisia's 24 governorates, each once", () => {
  assert.equal(GOVERNORATES.length, 24);
  assert.equal(new Set(GOVERNORATES.map((g) => g.slug)).size, 24);
  for (const g of GOVERNORATES) assert.ok(g.towns.length > 0, g.slug);
});

test("known stays land in the right governorate", () => {
  // Coordinates as Nuitee gives them.
  const cases: [string, number, number, string][] = [
    ["Four Seasons Hotel Tunis (Gammarth)", 36.92041, 10.295076, "tunis"],
    ["The Residence Tunis (Gammarth)", 36.926382, 10.274878, "tunis"],
    ["Dar El Jeld (Medina)", 36.799359, 10.168572, "tunis"],
    ["La Badira (Hammamet)", 36.404415, 10.648952, "nabeul"],
    ["Hasdrubal Thalassa (Port El Kantaoui)", 35.89008, 10.59796, "sousse"],
    ["Royal El Mansour (Mahdia)", 35.512383, 11.049355, "mahdia"],
    ["Manaret Kerkennah", 34.681687, 11.158348, "sfax"],
    ["La Cigale Tabarka", 36.954293, 8.758221, "jendouba"],
    ["Hasdrubal Prestige (Djerba)", 33.860652, 10.97944, "medenine"],
    ["The Mora Sahara (Tozeur)", 33.896336, 8.079331, "tozeur"],
    ["The Residence Douz", 33.429277, 9.016057, "kebili"],
  ];
  for (const [name, lat, lng, slug] of cases) assert.equal(governorateOf(lat, lng), slug, name);
});

test("no governorate without usable coordinates or far from Tunisia", () => {
  assert.equal(governorateOf(null, 10), null);
  assert.equal(governorateOf(Number.NaN, 10), null);
  assert.equal(governorateOf(48.85, 2.35), null);
});

test("names and slugs", () => {
  assert.equal(governorateName("medenine"), "Médenine");
  assert.equal(governorateName("nowhere"), "");
  assert.equal(governorateName(null), "");
  assert.ok(isGovernorate("le-kef"));
  assert.ok(!isGovernorate("Le Kef"));
});
