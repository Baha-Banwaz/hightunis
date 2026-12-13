import { test } from "node:test";
import assert from "node:assert/strict";
import { BACKUP_PLANNER_MODEL, DEFAULT_PLANNER_MODEL, backupModel, plannerModel } from "./model.ts";

test("Claude Sonnet 5.5, called directly, when PLANNER_MODEL is unset or blank", () => {
  for (const configured of [undefined, "", "   "]) {
    const m = plannerModel(configured);
    assert.equal(m.id, DEFAULT_PLANNER_MODEL);
    assert.equal(m.viaGateway, false);
    assert.equal(m.isClaude, true);
    assert.deepEqual(m.prices, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 });
  }
});

test("a creator/model name goes through Vercel AI Gateway", () => {
  const gemini = plannerModel(" google/gemini-4-hydrogen ");
  assert.equal(gemini.id, "google/gemini-4-hydrogen");
  assert.equal(gemini.viaGateway, true);
  assert.equal(gemini.isClaude, false);
  assert.deepEqual(gemini.prices, { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 0 });

  const claudeViaGateway = plannerModel("anthropic/claude-sonnet-5-5");
  assert.equal(claudeViaGateway.viaGateway, true);
  assert.equal(claudeViaGateway.isClaude, true, "keeps its cache breakpoints");

  assert.equal(plannerModel("acme/new-model").prices, null, "unknown price");
});

test("a gemini-… name is Google's Gemini API, called directly", () => {
  const gemini = plannerModel("gemini-4-hydrogen");
  assert.equal(gemini.provider, "google");
  assert.equal(gemini.viaGateway, false);
  assert.equal(gemini.isClaude, false);
  assert.equal(gemini.serverFallback, false);
  assert.deepEqual(gemini.prices, { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 0 });
});

test("Claude Haiku 5.5 stands in, and takes no server-side fallback setting", () => {
  const sonnet = plannerModel(undefined);
  assert.equal(sonnet.serverFallback, true);

  const backup = backupModel(plannerModel("gemini-4-hydrogen"));
  assert.equal(backup?.id, BACKUP_PLANNER_MODEL);
  assert.equal(backup?.provider, "anthropic");
  assert.equal(backup?.isClaude, true);
  assert.equal(backup?.serverFallback, false, "Haiku rejects the fallbacks setting");
  assert.deepEqual(backup?.prices, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 });

  assert.equal(backupModel(plannerModel("gemini-4-hydrogen"), " claude-sonnet-5-5 ")?.id, "claude-sonnet-5-5", "PLANNER_BACKUP_MODEL");
  assert.equal(backupModel(plannerModel("claude-haiku-5-5")), null, "no backup for itself");
});
