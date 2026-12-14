// One whole guest turn through runPlannerTurn, with the Anthropic API, LiteAPI
// and Supabase all faked behind a patched global fetch. Checks the request
// the model gets (model, effort, fallbacks, eager streaming, cache
// breakpoints), the same turn through Vercel AI Gateway on another model,
// Gemini called directly with Claude Haiku standing in when it fails or
// declines (and the other way round: Haiku first, Gemini behind it), that
// blocks go back unchanged, that a failed or rejected tool does not stop the
// turn, and that the plan is priced from the tool results.
//
// Wire payloads are loose JSON here, so `any` is allowed in this file only.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlannerEvent } from "./types.ts";
import { DESTINATION_SEED } from "./destinations-seed.ts";

// supabase-admin builds its client at import time; give it a host that the
// fake fetch below answers with 503.
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
const { runPlannerTurn } = await import("./run.ts");

const CHECKIN = "2027-02-05",
  CHECKOUT = "2027-02-08";
const requests: any[] = [];
const seenHeaders: Record<string, string>[] = [];
const seenUrls: string[] = [];

const sse = (events: any[]) =>
  new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), {
    status: 200,
    headers: { "content-type": "text/event-stream", "request-id": "req_test" },
  });

const message = (blocks: any[], stop: string) => {
  const ev: any[] = [
    {
      type: "message_start",
      message: {
        id: "msg_" + requests.length,
        type: "message",
        role: "assistant",
        model: "claude-sonnet-5-5",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 100, output_tokens: 0 },
      },
    },
  ];
  blocks.forEach((b, index) => {
    if (b.type === "text") {
      ev.push({ type: "content_block_start", index, content_block: { type: "text", text: "" } });
      for (const piece of b.text.match(/.{1,12}/g))
        ev.push({ type: "content_block_delta", index, delta: { type: "text_delta", text: piece } });
    } else {
      ev.push({ type: "content_block_start", index, content_block: { type: "tool_use", id: b.id, name: b.name, input: {} } });
      const json = JSON.stringify(b.input);
      for (let i = 0; i < json.length; i += 40)
        ev.push({ type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: json.slice(i, i + 40) } });
    }
    ev.push({ type: "content_block_stop", index });
  });
  ev.push({ type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 50 } });
  ev.push({ type: "message_stop" });
  return sse(ev);
};

const liteapi = {
  data: [
    {
      hotelId: "h1",
      roomTypes: [
        {
          offerId: "offer-h1",
          rates: [
            {
              boardName: "Half board",
              retailRate: {
                total: [{ amount: 540, currency: "EUR" }],
                suggestedSellingPrice: [{ amount: 600 }],
                taxesAndFees: [{ included: false, amount: 9, currency: "EUR" }],
              },
              cancellationPolicies: { refundableTag: "RFN" },
            },
          ],
        },
      ],
    },
  ],
  hotels: [
    {
      id: "h1",
      name: "Dar Test",
      main_photo: "https://static.cupid.travel/h1.jpg",
      latitude: 33.81,
      longitude: 10.96,
      rating: 9.0,
      reviewCount: 120,
      stars: 4,
    },
  ],
};

let liteCalls = 0;
const galleryUrls: string[] = [];
const fakeFetch = (async (input: any, init: any) => {
  const url = typeof input === "string" ? input : (input.url ?? String(input));
  if (url.includes("api.anthropic.com") || url.includes("ai-gateway.vercel.sh")) {
    const body = JSON.parse(init.body);
    requests.push(body);
    seenUrls.push(url);
    const h = new Headers(init.headers);
    seenHeaders.push(Object.fromEntries(h.entries()));
    const round = requests.length;
    if (round === 1) {
      return message(
        [
          { type: "text", text: "Let me look at Djerba for you." },
          {
            type: "tool_use",
            id: "toolu_a",
            name: "search_hotels",
            input: { destination: "djerba", checkin: CHECKIN, checkout: CHECKOUT, adults: 2, style: "any" },
          },
          {
            type: "tool_use",
            id: "toolu_b",
            name: "search_partner_stays",
            input: { destination: "djerba", checkin: CHECKIN, checkout: CHECKOUT, guests: 2 },
          },
          { type: "tool_use", id: "toolu_c", name: "search_experiences", input: { destination: "djerba", interests: ["food"] } },
          {
            type: "tool_use",
            id: "toolu_d",
            name: "search_hotels",
            input: { destination: "atlantis", checkin: CHECKIN, checkout: CHECKOUT, adults: 2 },
          },
        ],
        "tool_use",
      );
    }
    if (round === 2) {
      const results = body.messages.at(-1).content;
      const hotelResult = JSON.parse(results.find((r: any) => r.tool_use_id === "toolu_a").content);
      const ref = hotelResult.results[0].ref;
      return message(
        [
          {
            type: "tool_use",
            id: "toolu_e",
            name: "submit_plan",
            input: {
              intro: "Three slow days on Djerba.",
              checkin: CHECKIN,
              checkout: CHECKOUT,
              adults: 2,
              children_ages: [],
              days: [
                { date: CHECKIN, title: "Arrive", location: "Djerba", activities: ["Settle in"] },
                { date: "2027-02-06", title: "Houmt Souk", location: "Djerba", activities: [] },
                { date: "2027-02-07", title: "Beach", location: "Djerba", activities: [] },
              ],
              stays: [{ ref }, { ref: "hotel:invented-offer" }],
              experiences: [],
              transfers: [],
              notes: ["City tax is paid locally."],
            },
          },
        ],
        "tool_use",
      );
    }
    return message([{ type: "text", text: "Here is your plan. Shall I make it cheaper?" }], "end_turn");
  }
  if (url.includes("api.liteapi.travel/v3.0/data/hotel?")) {
    galleryUrls.push(url);
    const hotelImages = ["pool", "lobby", "room"].map((n, i) => ({ url: `https://static.cupid.travel/h1-${n}.jpg`, defaultImage: i === 0 }));
    return new Response(JSON.stringify({ data: { hotelImages } }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (url.includes("api.liteapi.travel")) {
    liteCalls++;
    return new Response(JSON.stringify(liteapi), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (url.includes("supabase"))
    return new Response(JSON.stringify({ message: "down" }), { status: 503, headers: { "content-type": "application/json" } });
  throw new TypeError("unexpected fetch " + url);
}) as typeof fetch;

test("a guest turn: tools in parallel, partial failure, plan priced from results", async (t) => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  const errors = t.mock.method(console, "error", () => {});
  const infos = t.mock.method(console, "info", () => {});
  const events: PlannerEvent[] = [];
  const saved: any[] = [];
  await runPlannerTurn({
    sessionId: "11111111-2222-4333-8444-555555555555",
    history: [],
    guestMessage: "3 nights in Djerba in February, somewhere quiet",
    destinations: DESTINATION_SEED,
    send: (e) => events.push(e),
    signal: new AbortController().signal,
    append: async (_id: string, m: any) => {
      saved.push(m);
    },
    env: { ANTHROPIC_API_KEY: "sk-test", LITEAPI_KEY: "lite-test", LITEAPI_WHITELABEL_URL: "https://book.example.com" },
  });

  // Requests to the model
  assert.equal(requests.length, 2, "two model rounds: searches, then the plan; nothing after submit_plan");
  const r0 = requests[0];
  assert.equal(r0.model, "claude-sonnet-5-5");
  assert.equal(r0.stream, true);
  assert.equal(r0.fallbacks, "default");
  assert.deepEqual(r0.output_config, { effort: "low" });
  assert.deepEqual(r0.cache_control, { type: "ephemeral" }, "automatic caching of the conversation");
  assert.ok(
    r0.tools.every((t: any) => t.eager_input_streaming === true),
    "eager streaming on every tool",
  );
  assert.ok(r0.tools.at(-1).cache_control, "cache breakpoint on last tool");
  assert.ok(r0.system.at(-1).cache_control, "cache breakpoint on last system block");
  assert.ok(!JSON.stringify(r0.system).includes("2026-"), "date kept out of the cached system prompt");
  assert.ok(seenHeaders[0]["anthropic-beta"]?.includes("server-side-fallback-2026-07-01"), "beta header");
  assert.ok(seenHeaders[0]["x-api-key"] === "sk-test" || seenHeaders[0]["authorization"]?.endsWith("sk-test"), "api key sent");
  // The second request carries the assistant blocks unchanged plus all four results.
  const r1 = requests[1];
  assert.equal(r1.messages.length, 3);
  assert.equal(r1.messages[1].content.length, 5, "assistant text + 4 tool_use blocks passed back");
  const results = r1.messages[2].content;
  assert.deepEqual(
    results.map((r: any) => r.tool_use_id),
    ["toolu_a", "toolu_b", "toolu_c", "toolu_d"],
  );
  const byId = Object.fromEntries(results.map((r: any) => [r.tool_use_id, r]));
  assert.ok(!byId.toolu_a.is_error, "hotels ok");
  assert.equal(byId.toolu_b.is_error, true, "partner stays fail gracefully when Supabase is down");
  assert.ok(!byId.toolu_c.is_error, "experiences: no key is a note, not an error");
  assert.equal(byId.toolu_d.is_error, true, "unknown destination rejected");
  assert.equal(liteCalls, 1, "one rate search");
  assert.equal(galleryUrls.length, 1, "and the chosen hotel's photos, once the plan is in");
  assert.match(galleryUrls[0]!, /hotelId=h1/);

  // Events to the browser
  const text = events
    .filter((e) => e.type === "text")
    .map((e: any) => e.delta)
    .join("");
  assert.equal(text, "Let me look at Djerba for you.");
  const plan = (events.find((e) => e.type === "plan") as any).plan;
  assert.equal(plan.stays.length, 1, "invented ref dropped");
  assert.equal(plan.stays[0].totalEur, 540, "priced from the ledger at the retail rate");
  assert.deepEqual(
    plan.stays[0].photos,
    ["pool", "lobby", "room"].map((n) => `https://static.cupid.travel/h1-${n}.jpg`),
    "the hotel's gallery, for the quiet days",
  );
  assert.equal(plan.stays[0].bookedBy, "partner_link");
  // Book goes through our link, which opens the checkout for this very room.
  assert.equal(
    plan.stays[0].bookingUrl,
    `/api/hotels/h1/book?checkin=${CHECKIN}&checkout=${CHECKOUT}&adults=2&board=Half+board&refundable=1`,
  );
  assert.equal(plan.totals.totalEur, 540);
  assert.equal(plan.totals.payLocallyEur, 9);
  assert.ok(!events.some((e) => e.type === "error"), "no error event");

  // What was stored
  assert.equal(saved.length, 5, "guest, assistant, results, assistant, results+plan");
  assert.equal(saved[0].isGuestTurn, true);
  assert.ok(saved[4].plan, "plan stored with the submit_plan result");
  assert.ok(errors.mock.callCount() >= 1, "the failed partner-stay search is logged");
  // One usage line per turn: 2 rounds × (100 in, 50 out) at $2 / $10 per MTok.
  assert.equal(infos.mock.callCount(), 1);
  assert.equal(
    infos.mock.calls[0]!.arguments[0],
    "[planner] turn usage (claude-sonnet-5-5): 2 rounds, in 200 (cache read 0, write 0), out 100, ≈ $0.001",
  );
});

test("the same turn on another model through Vercel AI Gateway", async (t) => {
  const { plannerModel } = await import("./model.ts");
  const realFetch = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  // The gateway must never get the Anthropic key, even when it is in the environment.
  const realKey = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = "sk-must-not-leak";
  t.after(() => {
    globalThis.fetch = realFetch;
    if (realKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = realKey;
  });
  requests.length = 0;
  seenHeaders.length = 0;
  seenUrls.length = 0;
  t.mock.method(console, "error", () => {});
  const infos = t.mock.method(console, "info", () => {});
  const events: PlannerEvent[] = [];
  await runPlannerTurn({
    sessionId: "11111111-2222-4333-8444-666666666666",
    history: [],
    guestMessage: "3 nights in Djerba in February, somewhere quiet",
    destinations: DESTINATION_SEED,
    send: (e) => events.push(e),
    signal: new AbortController().signal,
    append: async () => {},
    model: plannerModel("google/gemini-4-hydrogen"),
    env: { AI_GATEWAY_TOKEN: "gw-test", LITEAPI_KEY: "lite-test", LITEAPI_WHITELABEL_URL: "https://book.example.com" },
  });

  assert.equal(requests.length, 2, "same loop: searches, then the plan");
  assert.ok(seenUrls.every((u) => u.startsWith("https://ai-gateway.vercel.sh/v1/messages")), "sent to the gateway");
  const r0 = requests[0];
  assert.equal(r0.model, "google/gemini-4-hydrogen");
  assert.deepEqual(r0.thinking, { type: "adaptive" });
  assert.deepEqual(r0.output_config, { effort: "low" }, "same low effort, mapped by the gateway");
  assert.equal(r0.fallbacks, undefined, "Anthropic-only settings left out");
  assert.equal(r0.cache_control, undefined);
  assert.ok(!seenHeaders[0]["anthropic-beta"], "no beta header");
  assert.ok(
    r0.tools.every((tool: any) => tool.eager_input_streaming === undefined && tool.cache_control === undefined),
    "plain tools",
  );
  assert.ok(r0.system.every((b: any) => b.cache_control === undefined), "no cache breakpoints");
  assert.equal(seenHeaders[0]["authorization"], "Bearer gw-test");
  assert.ok(!JSON.stringify(seenHeaders).includes("sk-must-not-leak"), "Anthropic key never sent");
  assert.equal(requests[1].messages[1].content.length, 5, "blocks passed back unchanged");

  assert.ok(events.some((e) => e.type === "plan"), "plan delivered");
  assert.ok(!events.some((e) => e.type === "error"), "no error event");
  // 200 in at $1.50, 100 out at $7.50 per MTok.
  assert.equal(
    infos.mock.calls[0]!.arguments[0],
    "[planner] turn usage (google/gemini-4-hydrogen): 2 rounds, in 200 (cache read 0, write 0), out 100, ≈ $0.001",
  );
});

test("a gateway model with no gateway credential stops before any request", async (t) => {
  const { plannerModel } = await import("./model.ts");
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return new Response("{}", { status: 500 });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  await assert.rejects(
    runPlannerTurn({
      sessionId: "11111111-2222-4333-8444-777777777777",
      history: [],
      guestMessage: "Djerba",
      destinations: DESTINATION_SEED,
      send: () => {},
      signal: new AbortController().signal,
      append: async () => {},
      model: plannerModel("google/gemini-4-hydrogen"),
      env: { ANTHROPIC_API_KEY: "sk-test" },
    }),
    /No AI Gateway credential/,
  );
  assert.equal(calls, 0);
});

test("usageLine prices a turn at the model's rates", async () => {
  const { usageLine } = await import("./run.ts");
  const { plannerModel } = await import("./model.ts");
  const turn = { rounds: 2, input: 3000, output: 2000, cacheRead: 20000, cacheWrite: 10000 };
  // Sonnet 5.5: 3k in at $2, 2k out at $10, 20k cache reads at $0.10, 10k writes at $2.50
  assert.equal(
    usageLine(turn),
    "[planner] turn usage (claude-sonnet-5-5): 2 rounds, in 3.0k (cache read 20.0k, write 10.0k), out 2.0k, ≈ $0.053",
  );
  // Gemini 4 Hydrogen: 3k in at $1.50, 2k out at $7.50, 20k cache reads at $0.075
  assert.equal(
    usageLine(turn, plannerModel("google/gemini-4-hydrogen")),
    "[planner] turn usage (google/gemini-4-hydrogen): 2 rounds, in 3.0k (cache read 20.0k, write 10.0k), out 2.0k, ≈ $0.021",
  );
  // An unknown price is left out rather than guessed.
  assert.equal(
    usageLine(turn, plannerModel("acme/new-model")),
    "[planner] turn usage (acme/new-model): 2 rounds, in 3.0k (cache read 20.0k, write 10.0k), out 2.0k",
  );
});

test("the model's own slips are dropped and refunded, and submit_plan is never blocked by the search limit", async (t) => {
  const realFetch = globalThis.fetch;
  const rounds: any[] = [];
  const experiences = Array.from({ length: 17 }, (_, i) => ({
    type: "tool_use",
    id: `toolu_x${i}`,
    name: "search_experiences",
    input: { destination: "djerba", interests: [`interest ${i}`] },
  }));
  globalThis.fetch = (async (input: any, init: any) => {
    const url = typeof input === "string" ? input : (input.url ?? String(input));
    if (url.includes("api.anthropic.com")) {
      rounds.push(JSON.parse(init.body));
      if (rounds.length === 1)
        return message(
          [
            // "February" read as a February that has passed.
            { type: "tool_use", id: "toolu_past", name: "search_hotels", input: { destination: "djerba", checkin: "2020-02-05", checkout: "2020-02-08", adults: 2 } },
            ...experiences.slice(0, 15),
          ],
          "tool_use",
        );
      // The retry round: the slip was refunded, so one more search fits.
      if (rounds.length === 2) return message(experiences.slice(15), "tool_use");
      return message(
        [
          {
            type: "tool_use",
            id: "toolu_plan",
            name: "submit_plan",
            input: {
              intro: "Three days on Djerba.",
              checkin: CHECKIN,
              checkout: CHECKOUT,
              adults: 2,
              days: [{ date: CHECKIN, title: "Arrive", location: "Djerba", activities: [] }],
            },
          },
        ],
        "tool_use",
      );
    }
    if (url.includes("supabase"))
      return new Response(JSON.stringify({ message: "down" }), { status: 503, headers: { "content-type": "application/json" } });
    throw new TypeError("unexpected fetch " + url);
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "info", () => {});

  const events: PlannerEvent[] = [];
  await runPlannerTurn({
    sessionId: "11111111-2222-4333-8444-555555555555",
    history: [],
    guestMessage: "3 nights in Djerba in February",
    destinations: DESTINATION_SEED,
    send: (e) => events.push(e),
    signal: new AbortController().signal,
    append: async () => {},
    env: { ANTHROPIC_API_KEY: "sk-test" },
  });

  const tools = events.filter((e): e is Extract<PlannerEvent, { type: "tool" }> => e.type === "tool");
  const past = tools.filter((e) => e.name === "search_hotels");
  assert.deepEqual(
    past.map((e) => e.status),
    ["running", "skipped"],
    "the past-dated search is withdrawn from the panel",
  );
  // 15 + 1 searches fit once the slip is refunded; the 17th is refused before it runs.
  assert.equal(tools.filter((e) => e.name === "search_experiences" && e.status === "done").length, 16);
  const pastResult = JSON.parse(rounds[1].messages.at(-1).content.find((r: any) => r.tool_use_id === "toolu_past").content);
  assert.match(pastResult.error, /use 20\d\d-02-05/, "the model is told which date to use");
  const retry = rounds[2].messages.at(-1).content;
  assert.ok(!retry.find((r: any) => r.tool_use_id === "toolu_x15").is_error);
  assert.match(JSON.parse(retry.find((r: any) => r.tool_use_id === "toolu_x16").content).error, /limit/);
  assert.ok(events.some((e) => e.type === "plan"), "submit_plan runs although the search limit was reached");
  assert.ok(!events.some((e) => e.type === "error"));
});

test("what the guest removed on the cards is told to the model with their next message", async (t) => {
  const realFetch = globalThis.fetch;
  const bodies: any[] = [];
  globalThis.fetch = (async (input: any, init: any) => {
    const url = typeof input === "string" ? input : (input.url ?? String(input));
    if (!url.includes("api.anthropic.com")) throw new TypeError("unexpected fetch " + url);
    bodies.push(JSON.parse(init.body));
    return message([{ type: "text", text: "Done: the Kairouan day is out." }], "end_turn");
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  t.mock.method(console, "info", () => {});
  const experience = { kind: "experience", ref: "exp:K1", title: "Kairouan day trip", destination: "hammamet", fromPriceEur: 70, rating: 4.8, reviews: 90, duration: "10 h", photo: null, url: "https://www.viator.com/k" };
  const history = [
    { role: "user" as const, content: [{ type: "text", text: "Two weeks in Hammamet" }] },
    { role: "assistant" as const, content: [{ type: "tool_use", id: "toolu_x", name: "search_experiences", input: { destination: "hammamet", interests: ["history"] } }] },
    { role: "user" as const, content: [{ type: "tool_result", tool_use_id: "toolu_x", content: JSON.stringify({ results: [experience] }) }] },
    { role: "assistant" as const, content: [{ type: "text", text: "Here is your plan." }] },
  ];
  const saved: any[] = [];
  const run = (removed?: { experiences?: string[]; transfers?: string[] }) =>
    runPlannerTurn({
      sessionId: "11111111-2222-4333-8444-888888888888",
      history,
      guestMessage: "Make day 3 quieter",
      removed,
      destinations: DESTINATION_SEED,
      send: () => {},
      signal: new AbortController().signal,
      append: async (_id: string, m: any) => {
        saved.push(m);
      },
      env: { ANTHROPIC_API_KEY: "sk-test" },
    });

  await run({ experiences: ["exp:K1", "exp:invented"], transfers: [] });
  const turn = bodies[0].messages.at(-1).content;
  assert.equal(turn.length, 3, "date, the removal note, then the guest's words");
  assert.match(turn[0].text, /^\[Context from HighTunis, not from the guest: today is/);
  assert.equal(
    turn[1].text,
    '[Context from HighTunis, not from the guest: on the plan, the guest removed the experience "Kairouan day trip" (exp:K1).]',
  );
  assert.equal(turn[2].text, "Make day 3 quieter");
  assert.deepEqual(saved[0].content, turn, "stored as sent, so later turns keep the context");

  // Nothing removed, or only refs the tools never returned: no note.
  await run(undefined);
  await run({ experiences: ["exp:invented"] });
  assert.equal(bodies[1].messages.at(-1).content.length, 2);
  assert.equal(bodies[2].messages.at(-1).content.length, 2);
});

// --- Gemini, called directly, with Claude Haiku as the backup -----------------------

const geminiStream = (chunks: any[]) =>
  new Response(chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") + "data: [DONE]\n\n", {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
const geminiCall = (id: string, name: string, args: any, signature: string) => ({
  choices: [{ delta: { tool_calls: [{ id, type: "function", function: { name, arguments: JSON.stringify(args) }, extra_content: { google: { thought_signature: signature } } }] }, finish_reason: "stop" }],
  usage: { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1100 },
});
const planInput = (ref: string) => ({
  intro: "Three slow days on Djerba.",
  checkin: CHECKIN,
  checkout: CHECKOUT,
  adults: 2,
  days: [{ date: CHECKIN, title: "Arrive", location: "Djerba", activities: [] }],
  stays: [{ ref }],
});

test("a turn on Gemini, called directly: its signatures go back, the plan is priced", async (t) => {
  const { plannerModel, backupModel } = await import("./model.ts");
  const realFetch = globalThis.fetch;
  const bodies: any[] = [];
  const headers: Record<string, string>[] = [];
  globalThis.fetch = (async (input: any, init: any) => {
    const url = typeof input === "string" ? input : (input.url ?? String(input));
    if (url.startsWith("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")) {
      const body = JSON.parse(init.body);
      bodies.push(body);
      headers.push(Object.fromEntries(new Headers(init.headers).entries()));
      if (bodies.length === 1)
        return geminiStream([
          { choices: [{ delta: { content: "Let me look at Djerba." } }] },
          geminiCall("call_h", "search_hotels", { destination: "djerba", checkin: CHECKIN, checkout: CHECKOUT, adults: 2 }, "sig-h"),
        ]);
      const result = body.messages.find((m: any) => m.role === "tool" && m.tool_call_id === "call_h");
      const ref = JSON.parse(result.content).results[0].ref;
      return geminiStream([geminiCall("call_p", "submit_plan", planInput(ref), "sig-p")]);
    }
    if (url.includes("api.liteapi.travel"))
      return new Response(JSON.stringify(liteapi), { status: 200, headers: { "content-type": "application/json" } });
    if (url.includes("supabase"))
      return new Response(JSON.stringify({ message: "down" }), { status: 503, headers: { "content-type": "application/json" } });
    throw new TypeError("unexpected fetch " + url);
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  t.mock.method(console, "error", () => {});
  const warns = t.mock.method(console, "warn", () => {});
  const infos = t.mock.method(console, "info", () => {});
  const events: PlannerEvent[] = [];
  const saved: any[] = [];
  const model = plannerModel("gemini-4-hydrogen");
  await runPlannerTurn({
    sessionId: "11111111-2222-4333-8444-999999999999",
    history: [],
    guestMessage: "3 nights in Djerba in February",
    destinations: DESTINATION_SEED,
    send: (e) => events.push(e),
    signal: new AbortController().signal,
    append: async (_id: string, m: any) => {
      saved.push(m);
    },
    model,
    backup: backupModel(model),
    env: { GEMINI_API_KEY: "gem-test", ANTHROPIC_API_KEY: "sk-must-not-leak", LITEAPI_KEY: "lite-test", LITEAPI_WHITELABEL_URL: "https://book.example.com" },
  });

  assert.equal(bodies.length, 2);
  assert.ok(headers.every((h) => h.authorization === "Bearer gem-test"));
  assert.ok(!JSON.stringify(headers).includes("sk-must-not-leak"), "the Anthropic key stays with Anthropic");
  assert.equal(bodies[0].tools.length, 5, "all planner tools");
  const call = bodies[1].messages.find((m: any) => m.role === "assistant").tool_calls[0];
  assert.equal(call.extra_content.google.thought_signature, "sig-h", "Gemini's own signature, sent back");
  assert.deepEqual(
    events.filter((e) => e.type === "text").map((e: any) => e.delta),
    ["Let me look at Djerba."],
  );
  const plan = events.find((e): e is Extract<PlannerEvent, { type: "plan" }> => e.type === "plan");
  assert.ok(plan, "plan delivered");
  assert.equal(plan.plan.stays[0]!.name, "Dar Test");
  assert.ok(!events.some((e) => e.type === "error"));
  assert.equal(warns.mock.callCount(), 0, "no backup needed");
  // Stored in the Anthropic format, so Claude can read the turn later.
  assert.deepEqual(saved[1].content[1], {
    type: "tool_use",
    id: "call_h",
    name: "search_hotels",
    input: { destination: "djerba", checkin: CHECKIN, checkout: CHECKOUT, adults: 2 },
  });
  assert.equal(saved[2].content[0].type, "tool_result");
  // 2 rounds × (1000 in, 100 out) at $1.50 / $7.50 per MTok: $0.0045, shown to three places.
  assert.equal(infos.mock.callCount(), 1);
  assert.equal(
    infos.mock.calls[0]!.arguments[0],
    "[planner] turn usage (gemini-4-hydrogen): 2 rounds, in 2.0k (cache read 0, write 0), out 200, ≈ $0.004",
  );
});

/** Gemini answers each request with `gemini(n)`; Claude's requests are kept and answered with a short reply. */
const backupTurn = async (t: any, gemini: (n: number) => Response, opts: { geminiKey?: string; backup?: boolean } = {}) => {
  const { plannerModel, backupModel } = await import("./model.ts");
  const realFetch = globalThis.fetch;
  const claude: { body: any; headers: Record<string, string> }[] = [];
  let geminiCalls = 0;
  globalThis.fetch = (async (input: any, init: any) => {
    const url = typeof input === "string" ? input : (input.url ?? String(input));
    if (url.includes("generativelanguage.googleapis.com")) return gemini(++geminiCalls);
    if (url.includes("api.anthropic.com")) {
      claude.push({ body: JSON.parse(init.body), headers: Object.fromEntries(new Headers(init.headers).entries()) });
      return message([{ type: "text", text: "Here are some ideas for Djerba." }], "end_turn");
    }
    throw new TypeError("unexpected fetch " + url);
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  const errors = t.mock.method(console, "error", () => {});
  const warns = t.mock.method(console, "warn", () => {});
  const infos = t.mock.method(console, "info", () => {});
  const events: PlannerEvent[] = [];
  const saved: any[] = [];
  const model = plannerModel("gemini-4-hydrogen");
  const run = runPlannerTurn({
    sessionId: "11111111-2222-4333-8444-aaaaaaaaaaaa",
    history: [],
    guestMessage: "Ideas for Djerba?",
    destinations: DESTINATION_SEED,
    send: (e) => events.push(e),
    signal: new AbortController().signal,
    append: async (_id: string, m: any) => {
      saved.push(m);
    },
    model,
    backup: opts.backup === false ? null : backupModel(model),
    env: { GEMINI_API_KEY: opts.geminiKey ?? "gem-test", ANTHROPIC_API_KEY: "sk-test" },
  });
  return { run, claude, events, saved, errors, warns, infos, geminiCalls: () => geminiCalls };
};

test("when Gemini fails, Claude Haiku answers the same round", async (t) => {
  const turn = await backupTurn(t, () => new Response('[{"error":{"code":429,"message":"Resource exhausted"}}]', { status: 429 }));
  await turn.run;
  assert.equal(turn.geminiCalls(), 1, "tried once, not retried");
  assert.equal(turn.claude.length, 1);
  const { body, headers } = turn.claude[0]!;
  assert.equal(body.model, "claude-haiku-5-5");
  assert.deepEqual(body.output_config, { effort: "low" });
  assert.equal(body.fallbacks, undefined, "Haiku has no server-side fallback and rejects the setting");
  assert.ok(!String(headers["anthropic-beta"] ?? "").includes("server-side-fallback"));
  assert.deepEqual(body.cache_control, { type: "ephemeral" });
  assert.equal(body.messages.at(-1).content.at(-1).text, "Ideas for Djerba?", "the same conversation");
  assert.match(turn.warns.mock.calls[0]!.arguments[0], /gemini-4-hydrogen failed \(GeminiError: HTTP 429.*answering with claude-haiku-5-5/);
  assert.ok(!turn.events.some((e) => e.type === "error"), "the guest sees an answer, not an error");
  assert.equal(turn.saved.length, 2, "the guest turn and Haiku's reply; nothing from the failed round");
  assert.deepEqual(
    turn.infos.mock.calls.map((c: any) => c.arguments[0].match(/\((.+?)\)/)[1]),
    ["claude-haiku-5-5"],
    "a usage line for the model that answered",
  );
});

test("a request Gemini declines goes to Claude Haiku", async (t) => {
  const turn = await backupTurn(t, () =>
    geminiStream([{ choices: [{ delta: {}, finish_reason: "content_filter" }], usage: { prompt_tokens: 900, completion_tokens: 0, total_tokens: 900 } }]),
  );
  await turn.run;
  assert.equal(turn.claude.length, 1);
  assert.match(turn.warns.mock.calls[0]!.arguments[0], /declined the request; answering with claude-haiku-5-5/);
  assert.ok(!turn.events.some((e) => e.type === "error"));
  assert.ok(!turn.saved.some((m: any) => m.role === "assistant" && m.content.length === 0), "the refusal is not stored");
  assert.equal(turn.infos.mock.callCount(), 2, "both models are logged: the refusal was billed too");
});

test("with no Gemini key, Claude Haiku answers from the start", async (t) => {
  const turn = await backupTurn(t, () => geminiStream([]), { geminiKey: "" });
  await turn.run;
  assert.equal(turn.geminiCalls(), 0);
  assert.equal(turn.claude.length, 1);
  assert.match(turn.errors.mock.calls[0]!.arguments[0], /gemini-4-hydrogen is not set up .*answering with claude-haiku-5-5/);
});

test("the backup takes over once per turn, and without one the failure is the turn's", async (t) => {
  const noBackup = await backupTurn(t, () => new Response("{}", { status: 500 }), { backup: false });
  await assert.rejects(noBackup.run, /HTTP 500/);
  assert.equal(noBackup.claude.length, 0);
});

/** Claude Haiku first, Gemini as its backup: Haiku answers each request with `haiku(n)`. */
const haikuFirstTurn = async (t: any, haiku: (n: number) => Response) => {
  const { plannerModel, backupModel } = await import("./model.ts");
  const realFetch = globalThis.fetch;
  const gemini: any[] = [];
  let haikuCalls = 0;
  globalThis.fetch = (async (input: any, init: any) => {
    const url = typeof input === "string" ? input : (input.url ?? String(input));
    if (url.includes("api.anthropic.com")) return haiku(++haikuCalls);
    if (url.includes("generativelanguage.googleapis.com")) {
      gemini.push(JSON.parse(init.body));
      return geminiStream([
        { choices: [{ delta: { content: "Here are some ideas for Djerba." }, finish_reason: "stop" }], usage: { prompt_tokens: 900, completion_tokens: 50, total_tokens: 950 } },
      ]);
    }
    throw new TypeError("unexpected fetch " + url);
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  const warns = t.mock.method(console, "warn", () => {});
  const infos = t.mock.method(console, "info", () => {});
  const events: PlannerEvent[] = [];
  const saved: any[] = [];
  const model = plannerModel("claude-haiku-5-5");
  const backup = backupModel(model, "gemini-4-hydrogen");
  assert.equal(backup?.provider, "google");
  await runPlannerTurn({
    sessionId: "11111111-2222-4333-8444-aaaaaaaaaaaa",
    history: [],
    guestMessage: "Ideas for Djerba?",
    destinations: DESTINATION_SEED,
    send: (e) => events.push(e),
    signal: new AbortController().signal,
    append: async (_id: string, m: any) => {
      saved.push(m);
    },
    model,
    backup,
    env: { GEMINI_API_KEY: "gem-test", ANTHROPIC_API_KEY: "sk-test" },
  });
  return { gemini, events, saved, warns, infos, haikuCalls: () => haikuCalls };
};

test("Claude Haiku first and Gemini second: when Haiku fails, Gemini answers the same round", async (t) => {
  const overloaded = () =>
    new Response(JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }), {
      status: 529,
      headers: { "content-type": "application/json", "retry-after-ms": "5" },
    });
  const turn = await haikuFirstTurn(t, overloaded);
  assert.equal(turn.haikuCalls(), 2, "the SDK's one retry, then the backup");
  assert.equal(turn.gemini.length, 1);
  assert.equal(turn.gemini[0].model, "gemini-4-hydrogen");
  assert.match(turn.gemini[0].messages.at(-1).content, /Ideas for Djerba\?$/, "the same conversation");
  assert.match(turn.warns.mock.calls[0]!.arguments[0], /claude-haiku-5-5 failed .*answering with gemini-4-hydrogen/);
  assert.ok(!turn.events.some((e) => e.type === "error"), "the guest sees an answer, not an error");
  assert.equal(turn.saved.at(-1).content[0].text, "Here are some ideas for Djerba.");
  assert.deepEqual(
    turn.infos.mock.calls.map((c: any) => c.arguments[0].match(/\((.+?)\)/)[1]),
    ["gemini-4-hydrogen"],
  );
});

test("Claude Haiku first: a request Haiku declines goes to Gemini", async (t) => {
  const turn = await haikuFirstTurn(t, () => message([], "refusal"));
  assert.equal(turn.haikuCalls(), 1);
  assert.equal(turn.gemini.length, 1);
  assert.match(turn.warns.mock.calls[0]!.arguments[0], /claude-haiku-5-5 declined the request; answering with gemini-4-hydrogen/);
  assert.ok(!turn.events.some((e) => e.type === "error"));
});
