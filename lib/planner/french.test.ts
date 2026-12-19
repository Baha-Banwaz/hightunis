// A guest turn on the French site, through runPlannerTurn with the Anthropic
// API, Viator and Supabase faked behind a patched global fetch: the French
// instruction goes in the guest's message and not in the cached prefix,
// Viator is asked in French and its French titles are ranked by the guest's
// interests, and an error comes back with its code and French words.
//
// Wire payloads are loose JSON here, so `any` is allowed in this file only.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlannerEvent } from "./types.ts";
import { DESTINATION_SEED } from "./destinations-seed.ts";
import { PLANNER_ERRORS } from "../i18n/text/planner.ts";

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
const { runPlannerTurn } = await import("./run.ts");

const sse = (events: any[]) =>
  new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), {
    status: 200,
    headers: { "content-type": "text/event-stream", "request-id": "req_test" },
  });

/** A streamed model reply: optional tool_use blocks, then the stop reason. */
const reply = (blocks: any[], stop: string, id: string) => {
  const ev: any[] = [
    {
      type: "message_start",
      message: { id, type: "message", role: "assistant", model: "claude-sonnet-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 0 } },
    },
  ];
  blocks.forEach((b, index) => {
    ev.push({ type: "content_block_start", index, content_block: { type: "tool_use", id: b.id, name: b.name, input: {} } });
    ev.push({ type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
    ev.push({ type: "content_block_stop", index });
  });
  ev.push({ type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 50 } });
  ev.push({ type: "message_stop" });
  return sse(ev);
};

/** Viator's search answer: French titles, the medina tour rated best. */
const product = (code: string, title: string, rating: number, reviews: number) => ({
  productCode: code,
  title,
  description: "",
  productUrl: `https://www.viator.com/tours/${code}`,
  pricing: { summary: { fromPrice: 40 } },
  destinations: [{ ref: "27430", primary: true }],
  reviews: { combinedAverageRating: rating, totalReviews: reviews },
  duration: { fixedDurationInMinutes: 180 },
  tags: [],
});
const VIATOR = {
  products: [
    product("P1", "Balade dans la médina de Houmt Souk", 5, 900),
    product("P2", "Cours de cuisine tunisienne chez l'habitant", 4.6, 40),
    product("P3", "Histoire de Djerba : la synagogue de la Ghriba", 4.7, 60),
  ],
};

function fakeApis() {
  const requests: any[] = [];
  const viatorLanguages: string[] = [];
  const fetchImpl = (async (input: any, init: any) => {
    const url = typeof input === "string" ? input : (input.url ?? String(input));
    if (url.includes("api.anthropic.com")) {
      const body = JSON.parse(init.body);
      requests.push(body);
      if (requests.length === 1) {
        return reply(
          [{ id: "toolu_x", name: "search_experiences", input: { destination: "djerba", interests: ["food", "history"] } }],
          "tool_use",
          "msg_1",
        );
      }
      // Then the model declines: the guest sees the error in their language.
      return reply([], "refusal", "msg_2");
    }
    if (url.includes("api.viator.com/partner/products/search")) {
      viatorLanguages.push(new Headers(init.headers).get("accept-language") ?? "");
      return new Response(JSON.stringify(VIATOR), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.includes("supabase"))
      return new Response(JSON.stringify({ message: "down" }), { status: 503, headers: { "content-type": "application/json" } });
    throw new TypeError("unexpected fetch " + url);
  }) as typeof fetch;
  return { requests, viatorLanguages, fetchImpl };
}

async function turn(t: any, locale: "en" | "fr" | undefined) {
  const apis = fakeApis();
  const realFetch = globalThis.fetch;
  globalThis.fetch = apis.fetchImpl;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "info", () => {});
  t.mock.method(console, "warn", () => {});
  const events: PlannerEvent[] = [];
  await runPlannerTurn({
    sessionId: "11111111-2222-4333-8444-555555555555",
    history: [],
    guestMessage: "Trois nuits à Djerba en mai, pour deux",
    destinations: DESTINATION_SEED,
    send: (e) => events.push(e),
    signal: new AbortController().signal,
    append: async () => {},
    ...(locale ? { locale } : {}),
    env: { ANTHROPIC_API_KEY: "sk-test", VIATOR_API_KEY: "viator-test" },
  });
  const results = apis.requests[1].messages.at(-1).content;
  const found = JSON.parse(results.find((r: any) => r.tool_use_id === "toolu_x").content);
  return { ...apis, events, titles: (found.results ?? found.items).map((i: any) => i.title) as string[] };
}

test("a French turn: French asked for in the guest's message, Viator in French, French titles ranked by interest", async (t) => {
  const fr = await turn(t, "fr");
  const en = await turn(t, undefined);

  // The language rides in the guest's message, after the date; the cached
  // prefix (tools, then system) is byte for byte the English one.
  const frContext = fr.requests[0].messages[0].content[0].text as string;
  assert.match(frContext, /^\[Context from HighTunis, not from the guest: today is \d{4}-\d{2}-\d{2} in Tunisia\. The guest is on the French version of the site/);
  assert.match(en.requests[0].messages[0].content[0].text, /^\[Context from HighTunis, not from the guest: today is \d{4}-\d{2}-\d{2} in Tunisia\.\]$/);
  assert.equal(JSON.stringify(fr.requests[0].system), JSON.stringify(en.requests[0].system));
  assert.equal(JSON.stringify(fr.requests[0].tools), JSON.stringify(en.requests[0].tools));
  assert.equal(fr.requests[0].messages[0].content.at(-1).text, "Trois nuits à Djerba en mai, pour deux");

  assert.deepEqual(fr.viatorLanguages, ["fr-FR"]);
  assert.deepEqual(en.viatorLanguages, ["en-US"]);

  // "food" and "history" find the French cooking class and history tour
  // first; English matching finds neither, so the best-rated tour leads.
  assert.deepEqual(fr.titles.slice(0, 2).sort(), [
    "Cours de cuisine tunisienne chez l'habitant",
    "Histoire de Djerba : la synagogue de la Ghriba",
  ]);
  assert.equal(fr.titles[2], "Balade dans la médina de Houmt Souk");
  assert.equal(en.titles[0], "Balade dans la médina de Houmt Souk");

  // The refusal: its code, in French on the French site and in English otherwise.
  const frError = fr.events.find((e) => e.type === "error");
  assert.deepEqual(frError, { type: "error", code: "refusal", message: PLANNER_ERRORS.fr.refusal, retryable: false });
  const enError = en.events.find((e) => e.type === "error");
  assert.deepEqual(enError, {
    type: "error",
    code: "refusal",
    message: "I'm not able to help with that request. Please try describing your trip differently.",
    retryable: false,
  });
});
