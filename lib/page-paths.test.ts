import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BLOG_POST_PAGES, GUIDE_PAGES, STAY_PAGES } from "./page-paths.ts";

const app = join(dirname(fileURLToPath(import.meta.url)), "..", "app");

test("each pattern revalidatePath gets is the folder of a real page", () => {
  for (const pattern of [STAY_PAGES, BLOG_POST_PAGES, GUIDE_PAGES]) {
    assert.ok(existsSync(join(app, pattern, "page.tsx")), `${pattern}/page.tsx`);
  }
});
