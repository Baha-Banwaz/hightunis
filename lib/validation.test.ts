import { test } from "node:test";
import assert from "node:assert/strict";
import { ADMIN_SCHEMAS, adminHotelPatchSchema, adminRegionGuideSchema, inquiryFilterSchema, parseAdminPayload } from "./validation.ts";

// Run with: npm test   (node:test is built in - no test dependency)
//
// These exist because of a data-loss bug. z.object().partial() makes fields
// optional but leaves .default() in place, so an absent key still resolved to
// its default and Supabase wrote it over a real column:
//
//   {status:"booked"}  ->  {status:"booked", check_in:null, check_out:null}
//   {featured:true}    ->  {featured:true, gallery:[], amenities:[], order:0, published:true}
//
// An update must only ever write the columns the caller actually sent.

test("an update writes only the keys that were sent", () => {
  for (const collection of Object.keys(ADMIN_SCHEMAS)) {
    // One representative single-key payload per collection.
    const single: Record<string, Record<string, unknown>> = {
      properties: { featured: true },
      services: { published: false },
      blog_posts: { published: false },
      team: { name: "A Person" },
      testimonials: { published: false },
      inquiries: { status: "booked" },
      property_bookings: { note: "a note" },
    };

    const payload = single[collection];
    assert.ok(payload, `no sample payload for ${collection}`);

    const result = parseAdminPayload(collection, "update", payload);
    assert.ok(result.ok, `${collection}: expected the payload to validate`);
    assert.deepEqual(
      Object.keys(result.data).sort(),
      Object.keys(payload).sort(),
      `${collection}: update injected keys the caller never sent`
    );
  }
});

test("the reported bug: inline status change does not clear the dates", () => {
  const result = parseAdminPayload("inquiries", "update", { status: "booked" });
  assert.ok(result.ok);
  assert.deepEqual(result.data, { status: "booked" });
  assert.ok(!("check_in" in result.data), "check_in must not be written");
  assert.ok(!("check_out" in result.data), "check_out must not be written");
});

test("a property toggle does not wipe gallery, amenities or order", () => {
  for (const payload of [{ featured: true }, { published: false }]) {
    const result = parseAdminPayload("properties", "update", payload);
    assert.ok(result.ok);
    for (const key of ["gallery", "amenities", "order", "image_url"]) {
      assert.ok(!(key in result.data), `${key} must not be written by ${JSON.stringify(payload)}`);
    }
  }
});

test("a calendar edit does not reset source or orphan the inquiry link", () => {
  const result = parseAdminPayload("property_bookings", "update", {
    property_id: "11111111-1111-4111-8111-111111111111",
    start_date: "2026-10-01",
    end_date: "2026-10-05",
  });
  assert.ok(result.ok);
  assert.ok(!("source" in result.data), "source must not be reset to manual");
  assert.ok(!("inquiry_id" in result.data), "inquiry_id must not be nulled");
});

test("unblanking blog_posts does not null published_at", () => {
  const result = parseAdminPayload("blog_posts", "update", { published: false });
  assert.ok(result.ok);
  assert.ok(!("published_at" in result.data), "published_at must not be nulled");
});

test("create still applies defaults", () => {
  const result = parseAdminPayload("services", "create", {
    title: "Brand Strategy",
    description: "Positioning and identity work.",
  });
  assert.ok(result.ok);
  assert.equal(result.data.published, true);
  assert.equal(result.data.order, 0);
});

test("updates still validate and strip unknown keys", () => {
  const bad = parseAdminPayload("inquiries", "update", { status: "nonsense" });
  assert.ok(!bad.ok);

  // id is not in any schema, so it is stripped, leaving nothing to write.
  const injected = parseAdminPayload("inquiries", "update", {
    id: "00000000-0000-4000-8000-000000000000",
  });
  assert.ok(!injected.ok);
  assert.match(injected.error, /Nothing to update/);
});

test("an empty update is rejected rather than silently writing defaults", () => {
  const result = parseAdminPayload("properties", "update", {});
  assert.ok(!result.ok);
  assert.match(result.error, /Nothing to update/);
});

test("an unknown collection is rejected", () => {
  const result = parseAdminPayload("pg_catalog", "update", { x: 1 });
  assert.ok(!result.ok);
  assert.match(result.error, /Invalid collection/);
});

test("a client cannot set the server-owned revenue timestamps", () => {
  // confirmed_at / cancelled_at are deliberately absent from the schema, so
  // z.object() strips them. Backdating revenue must not be a client concern.
  const result = parseAdminPayload("inquiries", "update", {
    status: "booked",
    confirmed_at: "2020-01-01T00:00:00.000Z",
    cancelled_at: "2020-01-01T00:00:00.000Z",
  });
  assert.ok(result.ok);
  assert.deepEqual(result.data, { status: "booked" });
});

test("amount_cents and currency are admin-editable and validated", () => {
  const ok = parseAdminPayload("inquiries", "update", { amount_cents: 450000, currency: "EUR" });
  assert.ok(ok.ok);
  assert.equal(ok.data.amount_cents, 450000);
  assert.equal(ok.data.currency, "EUR");

  // Clearing an amount is legitimate.
  const cleared = parseAdminPayload("inquiries", "update", { amount_cents: null });
  assert.ok(cleared.ok);
  assert.equal(cleared.data.amount_cents, null);

  for (const bad of [{ amount_cents: -1 }, { amount_cents: 2147483648 }, { currency: "euro" }]) {
    assert.ok(!parseAdminPayload("inquiries", "update", bad).ok, JSON.stringify(bad));
  }
});

test("cancelled is now an accepted status; legacy values are not", () => {
  assert.ok(parseAdminPayload("inquiries", "update", { status: "cancelled" }).ok);
  for (const bad of ["closed", "in-progress", "CANCELLED", ""]) {
    assert.ok(!parseAdminPayload("inquiries", "update", { status: bad }).ok, bad);
  }
});

// ---------------------------------------------------------------------------
// Map coordinates
// ---------------------------------------------------------------------------

test("coordinates round-trip as numbers", () => {
  const r = parseAdminPayload("properties", "update", {
    latitude: 36.8702,
    longitude: 10.3417,
  });
  assert.ok(r.ok);
  assert.equal(r.data.latitude, 36.8702);
  assert.equal(r.data.longitude, 10.3417);
});

test("clearing a coordinate stores null, not 0", () => {
  // The trap: z.coerce.number() turns null into 0, and 0,0 is a real place
  // in the Gulf of Guinea. A cleared coordinate must not place the property
  // off the coast of Ghana.
  const r = parseAdminPayload("properties", "update", {
    latitude: null,
    longitude: "",
  });
  assert.ok(r.ok);
  assert.strictEqual(r.data.latitude, null);
  assert.strictEqual(r.data.longitude, null);
});

test("zero is still accepted as a real coordinate", () => {
  const r = parseAdminPayload("properties", "update", { latitude: 0 });
  assert.ok(r.ok);
  assert.strictEqual(r.data.latitude, 0);
});

test("out-of-range coordinates are rejected", () => {
  for (const bad of [{ latitude: 91 }, { latitude: -91 }, { longitude: 181 }, { longitude: -181 }]) {
    const r = parseAdminPayload("properties", "update", bad);
    assert.equal(r.ok, false, `${JSON.stringify(bad)} should be rejected`);
  }
});

test("a swapped pair for Tunisia is caught by the latitude range", () => {
  // Tunisia is near 36.8 N, 10.3 E. Swapped, latitude becomes 10.3, which is
  // legal, so the range check alone cannot catch every swap - but a longitude
  // beyond 90 in the latitude field is caught. The DB constraint and the
  // admin hint cover the rest.
  const r = parseAdminPayload("properties", "update", { latitude: 100.5 });
  assert.equal(r.ok, false);
});

test("coordinates are untouched when the client does not send them", () => {
  // The .partial() data-loss guard: an update that only toggles featured must
  // not write latitude/longitude at all.
  const r = parseAdminPayload("properties", "update", { featured: true });
  assert.ok(r.ok);
  assert.equal("latitude" in r.data, false);
  assert.equal("longitude" in r.data, false);
});

test("a stay's governorate can be set to one of the 24, or back to the sync's", () => {
  const id = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  assert.ok(adminHotelPatchSchema.safeParse({ id, governorate: "nabeul" }).success);
  assert.ok(adminHotelPatchSchema.safeParse({ id, governorate: null }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ id, governorate: "Nabeul" }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ id, governorate: "paris" }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ id, governorate: "nabeul", hidden: true }).success, "one change at a time");
});

test("a stay's own SEO title and description: trimmed, blank means generated, limited in length", () => {
  const id = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  const r = adminHotelPatchSchema.safeParse({ id, seo_title: "  Dar El Jeld, Tunis medina  ", seo_description: "" });
  assert.ok(r.success);
  assert.deepEqual(r.data, { id, seo_title: "Dar El Jeld, Tunis medina", seo_description: null });
  assert.ok(adminHotelPatchSchema.safeParse({ id, seo_title: null, seo_description: null }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ id, seo_title: "x".repeat(121), seo_description: null }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ id, seo_title: "x", seo_description: "y".repeat(321) }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ id, seo_title: "x", seo_description: "y", hidden: true }).success, "one change at a time");

  const p = parseAdminPayload("properties", "update", { seo_title: " Villa ", seo_description: "" });
  assert.ok(p.ok);
  assert.deepEqual(p.data, { seo_title: "Villa", seo_description: null });
  const untouched = parseAdminPayload("properties", "update", { featured: true });
  assert.ok(untouched.ok);
  assert.equal("seo_title" in untouched.data, false, "a toggle never clears them");
});

test("a stay's guide: trimmed, empty items dropped, empty means none, FAQs in full pairs", () => {
  const id = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  const r = adminHotelPatchSchema.safeParse({
    id,
    guide_best_for: " Couples. ",
    guide_body: "First paragraph.\r\n\r\nSecond.  ",
    guide_good_to_know: [" No pool. ", "", "  "],
    guide_faqs: [{ q: " Pool? ", a: " No. " }, { q: "", a: "" }],
  });
  assert.ok(r.success);
  assert.deepEqual(r.data, {
    id,
    guide_best_for: "Couples.",
    guide_body: "First paragraph.\n\nSecond.",
    guide_good_to_know: ["No pool."],
    guide_faqs: [{ q: "Pool?", a: "No." }],
  });

  const empty = adminHotelPatchSchema.safeParse({ id, guide_best_for: "", guide_body: "  ", guide_good_to_know: [""], guide_faqs: [] });
  assert.ok(empty.success);
  assert.deepEqual(empty.data, { id, guide_best_for: null, guide_body: null, guide_good_to_know: null, guide_faqs: null });

  const base = { id, guide_best_for: null, guide_body: "x", guide_good_to_know: [], guide_faqs: [] };
  assert.ok(!adminHotelPatchSchema.safeParse({ ...base, guide_faqs: [{ q: "Pool?", a: "" }] }).success, "a question needs an answer");
  assert.ok(!adminHotelPatchSchema.safeParse({ ...base, guide_faqs: [{ q: "Pool?", a: "No.", extra: 1 }] }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ ...base, guide_body: "x".repeat(20001) }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ ...base, guide_best_for: "x".repeat(401) }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ ...base, guide_good_to_know: Array(31).fill("x") }).success);
  assert.ok(!adminHotelPatchSchema.safeParse({ ...base, hidden: true }).success, "one change at a time");
  const missing: Partial<typeof base> = { ...base };
  delete missing.guide_faqs;
  assert.ok(!adminHotelPatchSchema.safeParse(missing).success, "all four fields are sent together");
});

test("admin guide edit: every field required, slug kept to an address, FAQs in pairs", () => {
  const ok = {
    slug: "where-to-stay-in-tunis",
    title: "  Where to stay in Tunis | HighTunis ",
    heading: "Where to stay in Tunis",
    meta_description: "Medina, Sidi Bou Said, La Marsa or Gammarth.",
    body: "## The short answer\r\n\r\nText.",
    faqs: [{ q: "Is it safe?", a: "Yes." }, { q: "", a: "" }],
  };
  const r = adminRegionGuideSchema.safeParse(ok);
  assert.ok(r.success);
  assert.equal(r.data.title, "Where to stay in Tunis | HighTunis");
  assert.equal(r.data.body, "## The short answer\n\nText.");
  assert.deepEqual(r.data.faqs, [{ q: "Is it safe?", a: "Yes." }], "empty pairs dropped");
  assert.ok(!adminRegionGuideSchema.safeParse({ ...ok, title: "  " }).success, "no empty title");
  assert.ok(!adminRegionGuideSchema.safeParse({ ...ok, body: "" }).success, "no empty body");
  assert.ok(!adminRegionGuideSchema.safeParse({ ...ok, meta_description: "x".repeat(321) }).success);
  assert.ok(!adminRegionGuideSchema.safeParse({ ...ok, slug: "../admin" }).success);
  assert.ok(!adminRegionGuideSchema.safeParse({ ...ok, faqs: [{ q: "Only a question", a: "" }] }).success);
  assert.ok(!adminRegionGuideSchema.safeParse({ ...ok, published_at: "2020-01-01" }).success, "no other columns");
  const { faqs: _faqs, ...noFaqs } = ok;
  void _faqs;
  assert.ok(!adminRegionGuideSchema.safeParse(noFaqs).success, "faqs must be sent");
});

test("the inquiries filter takes one enquiry's id (the team email's Admin link), and only a real id", () => {
  const id = "4b0c9a3e-1d2f-4c5b-9a8e-7f6d5c4b3a21";
  assert.equal(inquiryFilterSchema.parse({ id }).id, id);
  assert.equal(inquiryFilterSchema.safeParse({ id: "not-a-uuid" }).success, false);
  assert.equal(inquiryFilterSchema.safeParse({ id: "1,2" }).success, false);
});
