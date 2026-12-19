// IndexNow: tells Bing, Yandex, Seznam, Naver and the other IndexNow engines
// that pages changed, so they recrawl them without waiting for the sitemap.
// https://www.indexnow.org/documentation
//
// The key is public by design: engines verify it by fetching
// https://www.hightunis.com/<key>.txt, which is public/<key>.txt. If
// INDEXNOW_KEY is set it must match a file in public/, so the default below
// is the key that file holds.

export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_HOST = "www.hightunis.com";
export const INDEXNOW_MAX_URLS = 10_000;
const DEFAULT_KEY = "fe75844a4c85665c9821d331595da821";

export function indexNowKey(): string {
  return process.env.INDEXNOW_KEY?.trim() || DEFAULT_KEY;
}

export function keyLocation(key: string = indexNowKey()): string {
  return `https://${INDEXNOW_HOST}/${key}.txt`;
}

// Keeps only absolute https URLs on www.hightunis.com, deduplicated, in the
// order given. Anything else would make the engine reject the whole batch.
export function filterSiteUrls(urls: readonly unknown[]): { kept: string[]; rejected: string[] } {
  const kept: string[] = [];
  const rejected: string[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    const text = typeof raw === "string" ? raw.trim() : "";
    let url: URL | null = null;
    try {
      url = new URL(text);
    } catch {
      url = null;
    }
    if (!url || url.protocol !== "https:" || url.hostname !== INDEXNOW_HOST || url.port || url.username || url.password) {
      rejected.push(String(raw));
      continue;
    }
    url.hash = "";
    const href = url.href;
    if (seen.has(href)) continue;
    seen.add(href);
    kept.push(href);
  }
  return { kept, rejected };
}

// Every <loc> in a sitemap, with XML entities decoded (sitemaps escape & as
// &amp;). Also accepts CDATA-wrapped values.
/**
 * The URLs whose path is `prefix` or lies under it ("/fr" keeps /fr and
 * /fr/listings/x, not /frontier). For sending one part of the site, such as
 * the French pages once they go live.
 */
export function urlsUnder(urls: readonly string[], prefix: string): string[] {
  const base = `/${prefix.replace(/^\/+|\/+$/g, "")}`;
  return urls.filter((raw) => {
    try {
      const path = new URL(raw).pathname.replace(/\/+$/, "") || "/";
      return base === "/" || path === base || path.startsWith(`${base}/`);
    } catch {
      return false;
    }
  });
}

export function parseSitemapLocs(xml: string): string[] {
  const out: string[] = [];
  for (const m of xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/loc>/gi)) {
    const value = m[1]
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&")
      .trim();
    if (value) out.push(value);
  }
  return out;
}

// The public pages a saved (or deleted) admin row appears on: its own page and
// the list it sits in. Unpublished rows have no public page, so they give
// nothing. A stay or estate has a French page too (/fr/listings), always
// indexed (its title and description are French even before its text is),
// so it is named as well; the blog is English only.
export function pageUrlsFor(
  collection: string,
  rows: readonly Record<string, unknown>[] | null | undefined,
): string[] {
  const base = collection === "properties" || collection === "hotels" ? "/listings" : collection === "blog_posts" ? "/blog" : null;
  if (!base) return [];
  const urls: string[] = [];
  for (const row of rows ?? []) {
    const slug = typeof row.slug === "string" ? row.slug.trim() : "";
    if (!slug) continue;
    if ("published" in row && row.published !== true) continue;
    urls.push(`https://${INDEXNOW_HOST}${base}/${encodeURIComponent(slug)}`);
  }
  if (!urls.length) return [];
  urls.push(`https://${INDEXNOW_HOST}${base}`);
  if (base === "/listings") return [...urls, ...urls.map((u) => u.replace(`${INDEXNOW_HOST}/listings`, `${INDEXNOW_HOST}/fr/listings`))];
  return urls;
}

// For the automatic pings (admin saves, the hotel sync): only the production
// deployment speaks for www.hightunis.com, never a preview or a laptop.
export function autoNotifyEnabled(): boolean {
  return process.env.VERCEL_ENV === "production";
}

// Fire-and-forget form of submitToIndexNow for the automatic pings: never
// throws, does nothing outside production or without URLs.
export async function notifyIndexNow(urls: readonly string[]): Promise<void> {
  if (!urls.length || !autoNotifyEnabled()) return;
  try {
    // The URLs in the log, so a ping can be checked afterwards.
    console.log(`[indexnow] notify ${urls.length}: ${urls.join(" ")}`);
    await submitToIndexNow(urls);
  } catch (err) {
    console.error("[indexnow] notify failed", err instanceof Error ? err.message : err);
  }
}

export type IndexNowBatch = { urls: number; status: number; ok: boolean; body?: string };
export type IndexNowResult = { submitted: number; rejected: string[]; batches: IndexNowBatch[]; ok: boolean };

// 200: received. 202: received, key validation still pending. Anything else is
// a failure: 400 bad request, 403 key not valid, 422 URLs not on the host,
// 429 too many requests.
const OK_STATUSES = new Set([200, 202]);

export async function submitToIndexNow(
  urls: readonly string[],
  opts: { fetch?: typeof fetch; key?: string } = {},
): Promise<IndexNowResult> {
  const doFetch = opts.fetch ?? fetch;
  const key = opts.key ?? indexNowKey();
  const { kept, rejected } = filterSiteUrls(urls);
  if (rejected.length) {
    console.warn(`[indexnow] skipped ${rejected.length} URL(s) not on https://${INDEXNOW_HOST}`);
  }

  const batches: IndexNowBatch[] = [];
  for (let i = 0; i < kept.length; i += INDEXNOW_MAX_URLS) {
    const urlList = kept.slice(i, i + INDEXNOW_MAX_URLS);
    let status = 0;
    let body: string | undefined;
    try {
      const res = await doFetch(INDEXNOW_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host: INDEXNOW_HOST, key, keyLocation: keyLocation(key), urlList }),
        signal: AbortSignal.timeout(15_000),
      });
      status = res.status;
      if (!OK_STATUSES.has(status)) body = (await res.text().catch(() => "")).slice(0, 500) || undefined;
    } catch (err) {
      body = err instanceof Error ? err.message : String(err);
    }
    const ok = OK_STATUSES.has(status);
    const line = `[indexnow] ${urlList.length} URL(s) -> HTTP ${status || "no response"} ${ok ? "ok" : "FAILED"}`;
    if (ok) console.log(line);
    else console.error(line, body ?? "");
    batches.push({ urls: urlList.length, status, ok, ...(body ? { body } : {}) });
  }

  return {
    submitted: kept.length,
    rejected,
    batches,
    ok: batches.length > 0 && batches.every((b) => b.ok),
  };
}
