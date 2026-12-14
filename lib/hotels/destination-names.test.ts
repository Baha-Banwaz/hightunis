import { test } from "node:test";
import assert from "node:assert/strict";
import { KNOWN_DESTINATIONS, knownDestination } from "./destination-names.ts";
import { GOVERNORATES } from "./governorates.ts";

const name = (town: string, governorate: string) => {
  const m = knownDestination(town, governorate);
  return m ? `${m.destination.name} (${m.how})` : null;
};

test("Djerba's towns are Djerba; Médenine's mainland towns are not", () => {
  assert.equal(name("Taguermess", "medenine"), "Djerba (town)");
  assert.equal(name("Houmt Souk", "medenine"), "Djerba (town)");
  assert.equal(name("Djerba Midun", "medenine"), "Djerba (named)");
  assert.equal(name("Jerba", "medenine"), "Djerba (itself)");
  for (const mainland of ["Zarzis", "Sidi ash Shammakh", "Tujan", "Médenine"]) assert.equal(name(mainland, "medenine"), null, mainland);
});

test("a town counts only in its own governorate, whatever its spelling", () => {
  assert.equal(name("Sidi Bou Saïd", "tunis"), "Sidi Bou Said (itself)");
  assert.equal(name("Marsa", "tunis"), "La Marsa (itself)");
  assert.equal(name("Yasmine Hammamet", "nabeul"), "Hammamet (named)");
  assert.equal(name("Port El Kantaoui", "sousse"), "Sousse (town)");
  assert.equal(name("Gammarth", "ariana"), null);
  assert.equal(name("Taguermess", null as unknown as string), null);
  assert.equal(name("", "medenine"), null);
});

test("every destination sits in a governorate of the region filter", () => {
  const slugs = new Set(GOVERNORATES.map((g) => g.slug));
  for (const d of KNOWN_DESTINATIONS) assert.ok(slugs.has(d.governorate), d.name);
});
