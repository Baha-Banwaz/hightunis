// Writes the approved region guides (lib/guides/region-guides-source.ts) into
// public.guides, only where a guide's row is missing: safe to run any number
// of times, and it never undoes an edit made in Admin > Guides.
//
//   npm run seed:guides
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the
// environment (or: set -a; . ./.env.local; set +a; npm run seed:guides).
// The site does the same on every "Sync now", on the nightly sync and when
// Admin > Guides is opened, and then also rebuilds the pages and tells
// IndexNow; after running this by hand, press Sync now for those.

import { seedRegionGuides } from "../lib/guides/seed.ts";

seedRegionGuides()
  .then((r) => {
    if (r.skipped) {
      console.error(`[region-guides] nothing written: ${r.skipped}`);
      process.exitCode = 1;
    } else console.log(r.inserted.length ? `[region-guides] written: ${r.inserted.join(", ")}` : "[region-guides] every guide already has its row; nothing to do.");
  })
  .catch((err) => {
    console.error("[region-guides]", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
