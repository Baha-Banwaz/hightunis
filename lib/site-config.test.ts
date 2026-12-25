import { test } from "node:test";
import assert from "node:assert/strict";
import { SITE_CONFIG } from "./site-config.ts";

// The profiles go out as `sameAs` in the TravelAgency JSON-LD on every page.
test("profiles are absolute https URLs, listed once each", () => {
  const profiles: readonly string[] = SITE_CONFIG.profiles;
  assert.ok(profiles.length > 0);
  for (const url of profiles) {
    const parsed = new URL(url);
    assert.equal(parsed.protocol, "https:", url);
    assert.equal(parsed.search, "", `${url} has a query string`);
    assert.equal(parsed.hash, "", `${url} has a fragment`);
    assert.ok(!url.endsWith("/"), `${url} ends with a slash`);
  }
  const hosts = profiles.map((url) => new URL(url).hostname);
  assert.equal(new Set(profiles).size, profiles.length, "a profile is listed twice");
  assert.equal(new Set(hosts).size, hosts.length, "two profiles on the same site");
});

test("profiles never point back at our own site", () => {
  for (const url of SITE_CONFIG.profiles) {
    assert.ok(!new URL(url).hostname.endsWith("hightunis.com"), url);
  }
});
