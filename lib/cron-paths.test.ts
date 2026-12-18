import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// Vercel's scheduler calls the cron routes without the admin cookie, so the
// proxy must let each one through by name (they check CRON_SECRET
// themselves). A cron missing from that list gets a 401 every night and
// never runs, as the nightly hotel sync did.

const root = new URL("../", import.meta.url);

test("every cron route is open in the proxy, and every scheduled one exists", () => {
  const proxy = readFileSync(new URL("proxy.ts", root), "utf8");
  const routes = readdirSync(new URL("app/api/admin/cron/", root), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => `/api/admin/cron/${d.name}`);
  assert.ok(routes.length >= 3);
  for (const path of routes) assert.ok(proxy.includes(`"${path}"`), `${path} is missing from PUBLIC_PATHS in proxy.ts`);

  const scheduled = (JSON.parse(readFileSync(new URL("vercel.json", root), "utf8")).crons as { path: string }[]).map((c) => c.path);
  for (const path of scheduled) assert.ok(routes.includes(path), `vercel.json schedules ${path}, which has no route`);
});
