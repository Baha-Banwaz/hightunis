// Gemini, called directly: the conversation as Gemini takes it, one streamed
// round read back into Anthropic-shaped blocks, thought signatures kept for
// the turn, and the failures that hand the turn to the backup.
//
// Wire payloads are loose JSON here, so `any` is allowed in this file only.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test } from "node:test";
import assert from "node:assert/strict";
import { GeminiError, geminiRound, SKIP_SIGNATURE, toGeminiMessages, toGeminiTools } from "./gemini.ts";

const stream = (chunks: any[], status = 200) =>
  new Response(chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") + "data: [DONE]\n\n", {
    status,
    headers: { "content-type": "text/event-stream" },
  });

const withFetch = (t: any, impl: (url: string, init: any) => Promise<Response>) => {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: any, init: any) => impl(typeof input === "string" ? input : String(input), init)) as typeof fetch;
  t.after(() => {
    globalThis.fetch = real;
  });
};

const baseInput = (over: Record<string, unknown> = {}) => ({
  model: "gemini-4-hydrogen",
  apiKey: "gem-test",
  system: "You are the concierge.",
  tools: [{ name: "search_hotels", description: "Search hotels", input_schema: { type: "object", properties: {} } }],
  messages: [{ role: "user" as const, content: [{ type: "text", text: "Djerba in May" }] }],
  maxTokens: 16000,
  signatures: new Map<string, string>(),
  signal: new AbortController().signal,
  onText: () => {},
  ...over,
});

test("the stored conversation as Gemini takes it", () => {
  const out = toGeminiMessages(
    "SYSTEM",
    [
      { role: "user", content: [{ type: "text", text: "context" }, { type: "text", text: "Djerba in May" }] },
      // Claude's thinking is left out; its text and tool calls stay.
      {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "", signature: "claude-sig" },
          { type: "text", text: "Let me look." },
          { type: "tool_use", id: "call_1", name: "search_hotels", input: { destination: "djerba" } },
          { type: "tool_use", id: "toolu_2", name: "search_experiences", input: { destination: "djerba", interests: [] } },
        ],
      },
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "call_1", content: '{"results":[]}' },
          { type: "tool_result", tool_use_id: "toolu_2", content: [{ type: "text", text: '{"error":"x"}' }], is_error: true },
        ],
      },
      // A reply that was only thinking has nothing for Gemini.
      { role: "assistant", content: [{ type: "thinking", thinking: "", signature: "s" }] },
      { role: "user", content: "Somewhere quieter" },
    ],
    new Map([["call_1", "gem-sig-1"]]),
  );
  assert.deepEqual(out, [
    { role: "system", content: "SYSTEM" },
    { role: "user", content: "context\n\nDjerba in May" },
    {
      role: "assistant",
      content: "Let me look.",
      tool_calls: [
        {
          id: "call_1",
          type: "function",
          function: { name: "search_hotels", arguments: '{"destination":"djerba"}' },
          extra_content: { google: { thought_signature: "gem-sig-1" } },
        },
        {
          id: "toolu_2",
          type: "function",
          function: { name: "search_experiences", arguments: '{"destination":"djerba","interests":[]}' },
          // Not Gemini's call, or not this turn's: Google's placeholder.
          extra_content: { google: { thought_signature: SKIP_SIGNATURE } },
        },
      ],
    },
    { role: "tool", tool_call_id: "call_1", content: '{"results":[]}' },
    { role: "tool", tool_call_id: "toolu_2", content: '{"error":"x"}' },
    { role: "user", content: "Somewhere quieter" },
  ]);
});

test("tools as functions, without Anthropic-only settings", () => {
  const tools = toGeminiTools([
    { name: "a", description: "A", input_schema: { type: "object" }, cache_control: { type: "ephemeral" }, eager_input_streaming: true } as any,
  ]);
  assert.deepEqual(tools, [{ type: "function", function: { name: "a", description: "A", parameters: { type: "object" } } }]);
});

test("one streamed round: text as it comes, tool calls with their signatures, usage", async (t) => {
  const seen: any[] = [];
  withFetch(t, async (url, init) => {
    seen.push({ url, headers: Object.fromEntries(new Headers(init.headers).entries()), body: JSON.parse(init.body) });
    return stream([
      { choices: [{ index: 0, delta: { role: "assistant", content: "Let me " } }] },
      { choices: [{ index: 0, delta: { content: "look." } }] },
      {
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                {
                  id: "call_9",
                  type: "function",
                  function: { name: "search_hotels", arguments: '{"destination":"djerba","adults":2}' },
                  extra_content: { google: { thought_signature: "sig-9" } },
                },
              ],
            },
          },
        ],
      },
      { choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 1000, completion_tokens: 50, total_tokens: 1200, prompt_tokens_details: { cached_tokens: 400 } } },
    ]);
  });
  const deltas: string[] = [];
  const signatures = new Map<string, string>();
  const reply = await geminiRound(baseInput({ signatures, onText: (d: string) => deltas.push(d) }));

  assert.equal(seen[0].url, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
  assert.equal(seen[0].headers.authorization, "Bearer gem-test");
  assert.equal(seen[0].body.model, "gemini-4-hydrogen");
  assert.equal(seen[0].body.reasoning_effort, "low");
  assert.equal(seen[0].body.max_completion_tokens, 16000);
  assert.equal(seen[0].body.stream, true);
  assert.equal(seen[0].body.messages[0].role, "system");

  assert.deepEqual(deltas, ["Let me ", "look."]);
  assert.deepEqual(reply.content, [
    { type: "text", text: "Let me look." },
    { type: "tool_use", id: "call_9", name: "search_hotels", input: { destination: "djerba", adults: 2 } },
  ]);
  assert.equal(reply.stopReason, "tool_use", "Gemini says 'stop' with tool calls");
  assert.equal(signatures.get("call_9"), "sig-9", "kept for the next round");
  // Thinking is in the total, not in completion_tokens.
  assert.deepEqual(reply.usage, { input: 600, output: 200, cacheRead: 400 });
});

test("a tool call streamed in pieces is put back together", async (t) => {
  withFetch(t, async () =>
    stream([
      { choices: [{ delta: { tool_calls: [{ index: 0, id: "call/1", function: { name: "search_hotels", arguments: '{"destin' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ation":"tozeur"}' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 1, id: "call_2", function: { name: "quote_transfer", arguments: "not json" } }] }, finish_reason: "tool_calls" }] },
    ]),
  );
  const reply = await geminiRound(baseInput());
  assert.deepEqual(reply.content, [
    { type: "tool_use", id: "call_1", name: "search_hotels", input: { destination: "tozeur" } },
    // Unreadable arguments: an empty input, which the tool's validation then explains.
    { type: "tool_use", id: "call_2", name: "quote_transfer", input: {} },
  ]);
  assert.equal(reply.stopReason, "tool_use");
});

test("refusals, cut-off replies, HTTP errors, empty replies and a silent API", async (t) => {
  let next: () => Promise<Response> = async () => stream([]);
  withFetch(t, async () => next());

  next = async () => stream([{ choices: [{ delta: {}, finish_reason: "content_filter" }] }]);
  assert.equal((await geminiRound(baseInput())).stopReason, "refusal");

  next = async () => stream([{ choices: [{ delta: { content: "Day one in" }, finish_reason: "length" }] }]);
  assert.equal((await geminiRound(baseInput())).stopReason, "max_tokens");

  next = async () => new Response('[{"error":{"code":429,"message":"Resource exhausted"}}]', { status: 429 });
  await assert.rejects(geminiRound(baseInput()), (err: any) => err instanceof GeminiError && err.status === 429 && /Resource exhausted/.test(err.message));

  next = async () => stream([{ choices: [{ delta: {}, finish_reason: "stop" }] }]);
  await assert.rejects(geminiRound(baseInput()), /empty reply/);

  next = async () => stream([{ error: { code: 500, message: "internal" } }]);
  await assert.rejects(geminiRound(baseInput()), (err: any) => err instanceof GeminiError && err.status === 500);

  // No headers within the wait: given up on, so the backup can answer in time.
  globalThis.fetch = ((_input: any, init: any) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    })) as typeof fetch;
  await assert.rejects(geminiRound(baseInput({ firstByteTimeoutMs: 20 })), (err: any) => err instanceof GeminiError && /no answer within/.test(err.message));
});
