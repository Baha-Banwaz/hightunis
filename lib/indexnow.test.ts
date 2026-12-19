import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  urlsUnder,
  filterSiteUrls,
  indexNowKey,
  INDEXNOW_ENDPOINT,
  INDEXNOW_MAX_URLS,
  keyLocation,
  notifyIndexNow,
  pageUrlsFor,
  parseSitemapLocs,
  submitToIndexNow,
} from "./indexnow.ts";

test("the default key is 32 hex characters and public/<key>.txt holds exactly it", () => {
  const prev = process.env.INDEXNOW_KEY;
  delete process.env.INDEXNOW_KEY;
  try {
    const key = indexNowKey();
    assert.match(key, /^[0-9a-f]{32}$/);
    const file = readFileSync(new URL(`../public/${key}.txt`, import.meta.url), "utf8");
    assert.equal(file, key);
    assert.equal(keyLocation(key), `https://www.hightunis.com/${key}.txt`);
  } finally {
    if (prev !== undefined) process.env.INDEXNOW_KEY = prev;
  }
});

test("filterSiteUrls keeps https www.hightunis.com URLs only, deduplicated", () => {
  const { kept, rejected } = filterSiteUrls([
    "https://www.hightunis.com/",
    "https://www.hightunis.com/listings/dar-el-jeld",
    "https://www.hightunis.com/listings/dar-el-jeld#photos",
    "  https://www.hightunis.com/journal?x=1  ",
    "http://www.hightunis.com/listings",
    "https://hightunis.com/listings",
    "https://www.hightunis.com.evil.com/",
    "https://www.hightunis.com:8443/",
    "/listings",
    "not a url",
    42,
  ]);
  assert.deepEqual(kept, [
    "https://www.hightunis.com/",
    "https://www.hightunis.com/listings/dar-el-jeld",
    "https://www.hightunis.com/journal?x=1",
  ]);
  assert.equal(rejected.length, 7);
});

test("parseSitemapLocs reads every <loc> and decodes entities", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>https://www.hightunis.com</loc><lastmod>2026-12-01</lastmod></url>
<url>
  <loc>https://www.hightunis.com/listings?region=nabeul&amp;type=dar</loc>
</url>
<url><loc><![CDATA[https://www.hightunis.com/about]]></loc></url>
</urlset>`;
  assert.deepEqual(parseSitemapLocs(xml), [
    "https://www.hightunis.com",
    "https://www.hightunis.com/listings?region=nabeul&type=dar",
    "https://www.hightunis.com/about",
  ]);
});

type Call = { url: string; init: RequestInit };
function fakeFetch(statuses: number[]) {
  const calls: Call[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const status = statuses[calls.length - 1] ?? 200;
    return new Response(status === 200 || status === 202 ? null : "bad", { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

test("submitToIndexNow posts the IndexNow JSON with the right header", async () => {
  const { fn, calls } = fakeFetch([202]);
  const result = await submitToIndexNow(
    ["https://www.hightunis.com/", "https://evil.com/", "https://www.hightunis.com/"],
    { fetch: fn, key: "0123456789abcdef0123456789abcdef" },
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, INDEXNOW_ENDPOINT);
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(calls[0].init.headers, { "Content-Type": "application/json; charset=utf-8" });
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
    host: "www.hightunis.com",
    key: "0123456789abcdef0123456789abcdef",
    keyLocation: "https://www.hightunis.com/0123456789abcdef0123456789abcdef.txt",
    urlList: ["https://www.hightunis.com/"],
  });
  assert.equal(result.ok, true);
  assert.equal(result.submitted, 1);
  assert.deepEqual(result.rejected, ["https://evil.com/"]);
  assert.deepEqual(result.batches, [{ urls: 1, status: 202, ok: true }]);
});

test("submitToIndexNow splits more than 10,000 URLs into batches", async () => {
  const urls = Array.from({ length: INDEXNOW_MAX_URLS + 5 }, (_, i) => `https://www.hightunis.com/p/${i}`);
  const { fn, calls } = fakeFetch([200, 403]);
  const result = await submitToIndexNow(urls, { fetch: fn, key: "k" });
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(String(calls[0].init.body)).urlList.length, INDEXNOW_MAX_URLS);
  assert.equal(JSON.parse(String(calls[1].init.body)).urlList.length, 5);
  assert.equal(result.ok, false);
  assert.deepEqual(result.batches.map((b) => [b.status, b.ok]), [[200, true], [403, false]]);
});

test("submitToIndexNow sends nothing when no URL qualifies, and survives network errors", async () => {
  const empty = fakeFetch([]);
  const none = await submitToIndexNow(["http://www.hightunis.com/"], { fetch: empty.fn, key: "k" });
  assert.equal(empty.calls.length, 0);
  assert.equal(none.ok, false);

  const failing = (async () => {
    throw new Error("network down");
  }) as unknown as typeof fetch;
  const res = await submitToIndexNow(["https://www.hightunis.com/"], { fetch: failing, key: "k" });
  assert.deepEqual(res.batches, [{ urls: 1, status: 0, ok: false, body: "network down" }]);
});

test("pageUrlsFor gives a published row's page and its list, nothing for drafts; stays in both languages", () => {
  assert.deepEqual(
    pageUrlsFor("blog_posts", [
      { slug: "sidi-bou-said", published: true },
      { slug: "draft-post", published: false },
    ]),
    ["https://www.hightunis.com/blog/sidi-bou-said", "https://www.hightunis.com/blog"],
  );
  assert.deepEqual(pageUrlsFor("properties", [{ slug: "villa-x", published: true }]), [
    "https://www.hightunis.com/listings/villa-x",
    "https://www.hightunis.com/listings",
    "https://www.hightunis.com/fr/listings/villa-x",
    "https://www.hightunis.com/fr/listings",
  ]);
  assert.deepEqual(pageUrlsFor("hotels", [{ slug: "dar-el-jeld" }]), [
    "https://www.hightunis.com/listings/dar-el-jeld",
    "https://www.hightunis.com/listings",
    "https://www.hightunis.com/fr/listings/dar-el-jeld",
    "https://www.hightunis.com/fr/listings",
  ]);
  assert.deepEqual(pageUrlsFor("blog_posts", [{ slug: "draft", published: false }]), []);
  assert.deepEqual(pageUrlsFor("inquiries", [{ slug: "x" }]), []);
  assert.deepEqual(pageUrlsFor("properties", null), []);
});

test("notifyIndexNow only sends from the production deployment", async () => {
  const prev = process.env.VERCEL_ENV;
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return new Response(null, { status: 200 });
  }) as unknown as typeof fetch;
  try {
    delete process.env.VERCEL_ENV;
    await notifyIndexNow(["https://www.hightunis.com/"]);
    process.env.VERCEL_ENV = "preview";
    await notifyIndexNow(["https://www.hightunis.com/"]);
    assert.equal(calls, 0);
    process.env.VERCEL_ENV = "production";
    await notifyIndexNow([]);
    assert.equal(calls, 0);
    await notifyIndexNow(["https://www.hightunis.com/"]);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = realFetch;
    if (prev === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prev;
  }
});

test("urlsUnder keeps a path and what lies under it, nothing that only starts the same", () => {
  const urls = [
    "https://www.hightunis.com/",
    "https://www.hightunis.com/fr",
    "https://www.hightunis.com/fr/listings/dar-el-jeld",
    "https://www.hightunis.com/frontier",
    "https://www.hightunis.com/listings/fr",
    "not a url",
  ];
  assert.deepEqual(urlsUnder(urls, "/fr"), [
    "https://www.hightunis.com/fr",
    "https://www.hightunis.com/fr/listings/dar-el-jeld",
  ]);
  assert.deepEqual(urlsUnder(urls, "fr/"), urlsUnder(urls, "/fr"));
  assert.equal(urlsUnder(urls, "/").length, 5);
});
