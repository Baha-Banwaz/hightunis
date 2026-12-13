import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PLANNER_MODEL, plannerModel } from "./model.ts";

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
