// Dry run of the hotel sync against the real Nuitee API, saving nothing:
// prints the hotels the site would show, with their photos, description and
// facilities. Read-only calls only.
//
//   LITEAPI_KEY=... node scripts/try-sync-hotels.ts [out.json]
//
// (or: set -a; . ./.env.local; set +a; node scripts/try-sync-hotels.ts)

import { writeFileSync } from "node:fs";
import { DESTINATION_SEED } from "../lib/planner/destinations-seed.ts";
import { syncHotels, type HotelStore, type HotelUpsert } from "../lib/hotels/sync.ts";
import { facilityHighlights } from "../lib/hotels/content.ts";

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

const result = await syncHotels(DESTINATION_SEED, store, { apiKey });
for (const h of saved) {
  console.log(
    `${h.destination_slug.padEnd(20)} ${h.name.slice(0, 44).padEnd(44)} ${String(h.stars).padEnd(3)} ${String(h.rating).padEnd(4)} ${String(h.review_count).padStart(5)} reviews  ` +
      `${String(h.photos?.length ?? 0).padStart(2)} photos  ${String(h.description?.length ?? 0).padStart(2)} paragraphs  /${h.slug}  [${facilityHighlights(h.facilities ?? []).join(", ")}]`,
  );
}
console.log(`\n${result.inFeed} hotels; details fetched for ${result.detailsFetched}; failed: ${result.detailsFailed.join(", ") || "none"}`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(saved, null, 2));
