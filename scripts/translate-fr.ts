// The French translation from a computer with the keys: the same run as
// "Translate to French" in Admin and the nightly job, with no time limit.
//
//   npm run translate:fr                         everything new or changed
//   npm run translate:fr -- --dry-run            only list what would be translated
//   npm run translate:fr -- --kinds=guide,hotel --limit=5
//
// Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and
// ANTHROPIC_API_KEY in the environment, and LITEAPI_KEY for Nuitee's own
// French descriptions (or: set -a; . ./.env.local; set +a; npm run translate:fr).
// The pages pick up the French within the hour (they rebuild hourly); search
// engines are told when Admin or the nightly job translates something.

import { ENTITIES, summaryLine, type Entity } from "../lib/i18n/translate.ts";
import { runFrenchTranslationJob } from "../lib/i18n/translate-job.ts";

const args = process.argv.slice(2);
const value = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const kinds = value("kinds")
  ?.split(",")
  .map((k) => k.trim())
  .filter((k): k is Entity => (ENTITIES as readonly string[]).includes(k));
const limit = value("limit") ? Number(value("limit")) : undefined;
const dryRun = args.includes("--dry-run");

runFrenchTranslationJob({ kinds: kinds?.length ? kinds : undefined, limit: Number.isFinite(limit) ? limit : undefined, dryRun, concurrency: 3 })
  .then((r) => {
    if (dryRun) {
      console.log(`[translate-fr] ${r.todo} to translate${r.staled.length ? `, ${r.staled.length} reviewed rows would be marked stale` : ""}:`);
      for (const line of r.pending ?? []) console.log(`  ${line}`);
      return;
    }
    for (const d of r.done) console.log(`  done ${d.id}${d.description ? ` (description: ${d.description})` : ""}${d.dropped ? ` (left out: ${d.dropped.join(", ")})` : ""}`);
    for (const f of r.failed) console.log(`  FAILED ${f.id}: ${f.reason}`);
    console.log(summaryLine(r));
    if (r.failed.length) process.exitCode = 1;
  })
  .catch((err) => {
    console.error("[translate-fr]", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
