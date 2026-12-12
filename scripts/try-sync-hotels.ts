// Dry run of the hotel sync against the real Nuitee API, saving nothing:
// prints the stays the site would show, with their photos, description and
// facilities, and the count per governorate and kind. Read-only calls only.
//
//   LITEAPI_KEY=... node scripts/try-sync-hotels.ts [out.json] [details per run]
//
// (or: set -a; . ./.env.local; set +a; node scripts/try-sync-hotels.ts)

import { writeFileSync } from "node:fs";
import { DESTINATION_SEED } from "../lib/planner/destinations-seed.ts";
import { syncHotels, type HotelStore, type HotelUpsert } from "../lib/hotels/sync.ts";
import { facilityHighlights } from "../lib/hotels/content.ts";
import { GOVERNORATES } from "../lib/hotels/governorates.ts";

const apiKey = process.env.LITEAPI_KEY;
if (!apiKey) {
  console.error("Set LITEAPI_KEY.");
  process.exit(1);
}

const saved: HotelUpsert[] = [];
const store: HotelStore = {
  existing: async () => [],
  estateSlugs: async () => [],
  upsert: async (rows) => void saved.push(...rows),
  markOutOfFeed: async () => [],
};

const started = Date.now();
const perRun = process.argv[3] ? Number(process.argv[3]) : undefined;
const result = await syncHotels(DESTINATION_SEED, store, { apiKey, detailsPerRun: perRun });
const seconds = ((Date.now() - started) / 1000).toFixed(1);
for (const h of saved) {
  console.log(
    `${(h.governorate_auto ?? "?").padEnd(11)} ${h.kind.padEnd(5)} ${h.name.slice(0, 44).padEnd(44)} ${String(h.stars).padEnd(3)} ${String(h.rating).padEnd(4)} ${String(h.review_count).padStart(5)} reviews  ` +
      `${String(h.photos?.length ?? 0).padStart(2)} photos  ${String(h.description?.length ?? 0).padStart(2)} paragraphs  /${h.slug}  [${facilityHighlights(h.facilities ?? []).join(", ")}]`,
  );
}
console.log("\nPer governorate (hotel / dar / home):");
for (const g of GOVERNORATES) {
  const n = (k: string) => saved.filter((h) => h.governorate_auto === g.slug && h.kind === k).length;
  console.log(`  ${g.name.padEnd(12)} ${String(n("hotel")).padStart(3)} ${String(n("dar")).padStart(3)} ${String(n("home")).padStart(3)}`);
}
console.log(
  `\n${result.inFeed} stays (${result.byKind.hotel} hotels, ${result.byKind.dar} dars, ${result.byKind.home} homes) in ${seconds}s; ` +
    `details fetched for ${result.detailsFetched}, waiting ${result.detailsWaiting}; failed: ${result.detailsFailed.join(", ") || "none"}`,
);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(saved, null, 2));
