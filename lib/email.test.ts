import { test } from "node:test";
import assert from "node:assert/strict";
import { createResendClient, emailClientFromEnv, redactAddresses, DEFAULT_FROM, type EmailMessage } from "./email.ts";

// A fake Resend: records every request and answers from a script.
function fakeFetch(answers: (Response | Error)[]) {
  const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const fn = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), headers: init?.headers as Record<string, string>, body: JSON.parse(String(init?.body)) });
    const next = answers.shift() ?? new Response(JSON.stringify({ id: "extra" }), { status: 200 });
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
  return { fn, calls };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const MESSAGE: EmailMessage = {
  to: "guest@example.com",
  subject: "We've received your request – HighTunis",
  text: "Hello",
  html: "<p>Hello</p>",
  replyTo: "hello@hightunis.com",
  idempotencyKey: "inquiry-1-guest",
};

test("sends one POST with from, to, subject, text, html, reply_to and the idempotency key", async () => {
  const { fn, calls } = fakeFetch([json(200, { id: "re_123" })]);
  const client = createResendClient({ apiKey: "re_test", from: DEFAULT_FROM, fetch: fn });
  assert.deepEqual(await client.send(MESSAGE), { status: "sent", id: "re_123" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(calls[0].headers.Authorization, "Bearer re_test");
  assert.equal(calls[0].headers["Idempotency-Key"], "inquiry-1-guest");
  assert.deepEqual(calls[0].body, {
    from: "HighTunis <hello@hightunis.com>",
    to: ["guest@example.com"],
    subject: MESSAGE.subject,
    text: "Hello",
    html: "<p>Hello</p>",
    reply_to: "hello@hightunis.com",
  });
});

test("retries once when Resend is busy or failing, with the same idempotency key", async () => {
  for (const first of [json(500, { name: "internal_server_error" }), json(429, { name: "rate_limit_exceeded" }), new TypeError("fetch failed")]) {
    const { fn, calls } = fakeFetch([first, json(200, { id: "re_2" })]);
    const client = createResendClient({ apiKey: "k", from: DEFAULT_FROM, fetch: fn, retryDelayMs: 1 });
    assert.deepEqual(await client.send(MESSAGE), { status: "sent", id: "re_2" });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].headers["Idempotency-Key"], calls[1].headers["Idempotency-Key"]);
  }
});

test("a refusal is not retried, and its reason names no address", async () => {
  const { fn, calls } = fakeFetch([json(422, { name: "validation_error", message: "Invalid `to` field: guest@example.com" })]);
  const client = createResendClient({ apiKey: "k", from: DEFAULT_FROM, fetch: fn, retryDelayMs: 1 });
  const result = await client.send(MESSAGE);
  assert.equal(calls.length, 1);
  assert.equal(result.status, "failed");
  assert.equal(result.status === "failed" && result.reason, "Resend answered 422 (validation_error: Invalid `to` field: [address])");
});

test("two failed attempts give up with the last reason; nothing throws", async () => {
  const { fn, calls } = fakeFetch([new TypeError("fetch failed"), json(503, {})]);
  const client = createResendClient({ apiKey: "k", from: DEFAULT_FROM, fetch: fn, retryDelayMs: 1 });
  assert.deepEqual(await client.send(MESSAGE), { status: "failed", reason: "Resend answered 503" });
  assert.equal(calls.length, 2);
});

test("a Resend that never answers times out, twice, in plain words", async () => {
  const hang = (async (_url: string | URL, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      // AbortSignal.timeout does not keep Node running; this timer does, until the abort.
      const alive = setTimeout(() => {}, 5000);
      init?.signal?.addEventListener("abort", () => {
        clearTimeout(alive);
        reject(init.signal!.reason);
      });
    })) as typeof fetch;
  const client = createResendClient({ apiKey: "k", from: DEFAULT_FROM, fetch: hang, timeoutMs: 20, retryDelayMs: 1 });
  assert.deepEqual(await client.send(MESSAGE), { status: "failed", reason: "Resend did not answer within 0.02 s" });
});

test("without RESEND_API_KEY every email is skipped, and the log says so once", async () => {
  const warn = console.warn;
  const lines: string[] = [];
  console.warn = (...args: unknown[]) => void lines.push(args.join(" "));
  try {
    const client = emailClientFromEnv({ RESEND_API_KEY: "  " });
    assert.deepEqual(await client.send(MESSAGE), { status: "skipped", reason: "RESEND_API_KEY is not set" });
    assert.deepEqual(await emailClientFromEnv({}).send(MESSAGE), { status: "skipped", reason: "RESEND_API_KEY is not set" });
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(lines, ["[email] RESEND_API_KEY is not set: emails are skipped."]);
});

test("RESEND_FROM and the local test URL from the environment; the test URL is ignored on Vercel", async () => {
  const realFetch = globalThis.fetch;
  const urls: string[] = [];
  const froms: unknown[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    urls.push(String(url));
    froms.push(JSON.parse(String(init?.body)).from);
    return json(200, { id: "x" });
  }) as typeof fetch;
  try {
    await emailClientFromEnv({ RESEND_API_KEY: "k", RESEND_API_URL: "http://127.0.0.1:4010/emails" }).send(MESSAGE);
    await emailClientFromEnv({ RESEND_API_KEY: "k", RESEND_API_URL: "http://127.0.0.1:4010/emails", VERCEL: "1", RESEND_FROM: "Team <team@hightunis.com>" }).send(MESSAGE);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.deepEqual(urls, ["http://127.0.0.1:4010/emails", "https://api.resend.com/emails"]);
  assert.deepEqual(froms, ["HighTunis <hello@hightunis.com>", "Team <team@hightunis.com>"]);
});

test("redactAddresses", () => {
  assert.equal(redactAddresses("to <a.b+c@mail.example.org>, bad"), "to <[address]>, bad");
});
