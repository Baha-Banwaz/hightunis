// Submits every URL in the live sitemap to IndexNow.
//
//   npm run indexnow                 submit https://www.hightunis.com/sitemap.xml
//   npm run indexnow -- --dry-run    list what would be sent, send nothing
//   npm run indexnow -- <sitemap>    use another sitemap URL
//   npm run indexnow -- --only=/fr   only the URLs under a path (the French pages)
//
// Only https://www.hightunis.com URLs are sent; others are skipped.

import { parseSitemapLocs, submitToIndexNow, filterSiteUrls, keyLocation, urlsUnder } from "../lib/indexnow.ts";

const DEFAULT_SITEMAP = "https://www.hightunis.com/sitemap.xml";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const sitemap = args.find((a) => !a.startsWith("--")) ?? DEFAULT_SITEMAP;
  const only = args.find((a) => a.startsWith("--only="))?.slice("--only=".length);

  const res = await fetch(sitemap, { headers: { accept: "application/xml,text/xml" } });
  if (!res.ok) throw new Error(`${sitemap} answered HTTP ${res.status}`);
  const all = parseSitemapLocs(await res.text());
  console.log(`[indexnow] ${all.length} <loc> URL(s) in ${sitemap}`);
  if (!all.length) throw new Error("The sitemap has no <loc> entries.");
  const urls = only ? urlsUnder(all, only) : all;
  if (only) {
    console.log(`[indexnow] ${urls.length} of them under ${only}`);
    if (!urls.length) throw new Error(`No sitemap URL is under ${only}.`);
  }

  if (dryRun) {
    const { kept, rejected } = filterSiteUrls(urls);
    for (const u of kept) console.log(`  ${u}`);
    if (rejected.length) console.log(`[indexnow] would skip ${rejected.length}: ${rejected.join(", ")}`);
    console.log(`[indexnow] dry run: would send ${kept.length} URL(s), key file ${keyLocation()}`);
    return;
  }

  const result = await submitToIndexNow(urls);
  console.log(`[indexnow] ${result.ok ? "done" : "FAILED"}: ${result.submitted} URL(s) in ${result.batches.length} request(s)`);
  if (!result.ok) process.exitCode = 1;
}

main().catch((err) => {
  console.error("[indexnow]", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
