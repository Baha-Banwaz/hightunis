import { test } from "node:test";
import assert from "node:assert/strict";
import { KNOWN_DESTINATIONS, knownDestination, regionLabel, travellerPlace } from "./destination-names.ts";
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

test("the place line says what travellers search for", () => {
  assert.equal(travellerPlace("Taguermess", "medenine"), "Taguermess, Djerba");
  assert.equal(travellerPlace("Houmt Souk", "medenine"), "Houmt Souk, Djerba");
  assert.equal(travellerPlace("Djerba Midun", "medenine"), "Djerba Midun");
  assert.equal(travellerPlace("Jerba", "medenine"), "Djerba");
  assert.equal(travellerPlace("Hammamet", "nabeul"), "Hammamet, Nabeul");
  assert.equal(travellerPlace("Yasmine Hammamet", "nabeul"), "Yasmine Hammamet, Nabeul");
  assert.equal(travellerPlace("Port El Kantaoui", "sousse"), "Port El Kantaoui, Sousse");
  assert.equal(travellerPlace("Sousse", "sousse"), "Sousse");
  assert.equal(travellerPlace("Gammarth", "tunis"), "Gammarth, Tunis");
  assert.equal(travellerPlace("Douz", "kebili"), "Douz, Kébili");
  // Not part of a known destination: the town and its governorate, as before.
  assert.equal(travellerPlace("Sidi ash Shammakh", "medenine"), "Sidi ash Shammakh, Médenine");
  assert.equal(travellerPlace("Zarzis", "medenine"), "Zarzis, Médenine");
  assert.equal(travellerPlace("Médenine", "medenine"), "Médenine");
  assert.equal(travellerPlace("  ", "nabeul"), "Nabeul");
});

test("the region filter leads with the destination where it is the one people know", () => {
  assert.equal(regionLabel("medenine"), "Djerba & Médenine");
  assert.equal(regionLabel("nabeul"), "Hammamet & Nabeul");
  assert.equal(regionLabel("kebili"), "Douz & Kébili");
  assert.equal(regionLabel("jendouba"), "Tabarka & Jendouba");
  for (const same of ["tunis", "sousse", "monastir", "tozeur", "sfax"]) {
    assert.equal(regionLabel(same), GOVERNORATES.find((g) => g.slug === same)!.name, same);
  }
  assert.equal(regionLabel("atlantis"), "");
});
