// One planner round on Google's Gemini API, called directly.
//
// The planner keeps its conversation in the Anthropic Messages format (that is
// what is stored, and what Claude reads when it stands in). This file turns
// that conversation into a request to Gemini's OpenAI-compatible endpoint,
// streams the reply, and turns it back into Anthropic-shaped blocks: text and
// tool_use. Thinking blocks from Claude are left out; Gemini cannot read them.
//
// Thought signatures: Gemini signs each tool call it makes and wants the
// signature back with that call while the turn is still going, or it answers
// 400. The signatures of this turn are kept in memory (they are not stored);
// a call without one (an earlier turn, or a call Claude made) gets Google's
// documented placeholder, which Gemini accepts.

import { GEMINI_BASE_URL } from "./model.ts";

/** Google's documented placeholder for a tool call whose signature is not known. */
export const SKIP_SIGNATURE = "skip_thought_signature_validator";

/**
 * How long a round may take before the backup redoes it. Gemini sends nothing
 * until a reply with tool calls is written whole (15 to 30 s for a plan), so
 * this bounds the whole round, and leaves the backup time within the turn.
 */
export const FIRST_BYTE_TIMEOUT_MS = 45_000;

export class GeminiError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "GeminiError";
    this.status = status;
  }
}

type Block = { type?: string; [key: string]: unknown };
export type ConversationMessage = { role: "user" | "assistant" | "system"; content?: string | readonly unknown[] };
export type ToolDefinition = { name: string; description?: string; input_schema: unknown };

export type GeminiBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown };

export type GeminiReply = {
  content: GeminiBlock[];
  stopReason: "end_turn" | "tool_use" | "max_tokens" | "refusal";
  usage: { input: number; output: number; cacheRead: number };
};

type ChatToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
  extra_content: { google: { thought_signature: string } };
};
type ChatMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ChatToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

const blocksOf = (content: ConversationMessage["content"]): Block[] =>
  typeof content === "string" ? [{ type: "text", text: content }] : ((content ?? []) as Block[]);

const textOf = (content: unknown): string => {
  if (typeof content === "string") return content;
  if (Array.isArray(content))
    return content
      .map((b: Block) => (b?.type === "text" && typeof b.text === "string" ? b.text : ""))
      .filter(Boolean)
      .join("\n\n");
  return "";
};

/** The conversation as Gemini's OpenAI-compatible endpoint takes it. */
export function toGeminiMessages(
  system: string,
  messages: readonly ConversationMessage[],
  signatures: ReadonlyMap<string, string>,
): ChatMessage[] {
  const out: ChatMessage[] = [{ role: "system", content: system }];
  for (const message of messages) {
    const blocks = blocksOf(message.content);
    if (message.role === "system") {
      const text = textOf(blocks);
      if (text) out.push({ role: "system", content: text });
      continue;
    }
    if (message.role === "assistant") {
      const text = textOf(blocks);
      const calls: ChatToolCall[] = blocks
        .filter((b) => b?.type === "tool_use")
        .map((b) => ({
          id: String(b.id),
          type: "function",
          function: { name: String(b.name), arguments: JSON.stringify(b.input ?? {}) },
          extra_content: { google: { thought_signature: signatures.get(String(b.id)) ?? SKIP_SIGNATURE } },
        }));
      // A reply that was only thinking carries nothing Gemini can read.
      if (!text && calls.length === 0) continue;
      out.push({ role: "assistant", content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
      continue;
    }
    // Tool results come first in a user message, then anything the guest wrote.
    for (const b of blocks) {
      if (b?.type === "tool_result") out.push({ role: "tool", tool_call_id: String(b.tool_use_id), content: textOf(b.content) });
    }
    const text = textOf(blocks);
    if (text) out.push({ role: "user", content: text });
  }
  return out;
}

/** The tools as functions; Anthropic-only settings (cache breakpoints, eager streaming) are left out. */
export function toGeminiTools(tools: readonly ToolDefinition[]) {
  return tools.map((t) => ({
    type: "function" as const,
    function: { name: t.name, ...(t.description ? { description: t.description } : {}), parameters: t.input_schema },
  }));
}

/** Tool-use ids as the Anthropic format allows them, for when Claude reads this turn later. */
const safeId = (id: unknown, fallback: string) => {
  const clean = typeof id === "string" ? id.replace(/[^A-Za-z0-9_-]/g, "_") : "";
  return clean || fallback;
};

export type GeminiRoundInput = {
  model: string;
  apiKey: string;
  system: string;
  tools: readonly ToolDefinition[];
  messages: readonly ConversationMessage[];
  maxTokens: number;
  /** Tool-use id to thought signature, for this turn. Filled in with the calls this round makes. */
  signatures: Map<string, string>;
  signal: AbortSignal;
  onText: (delta: string) => void;
  firstByteTimeoutMs?: number;
};

type PartialCall = { id?: string; name: string; args: string; signature?: string };

export async function geminiRound(input: GeminiRoundInput): Promise<GeminiReply> {
  // Gemini gets FIRST_BYTE_TIMEOUT_MS to start answering; the turn's own
  // signal still stops everything. Cleared as soon as the reply starts.
  const startAbort = new AbortController();
  const timer = setTimeout(() => startAbort.abort(), input.firstByteTimeoutMs ?? FIRST_BYTE_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${GEMINI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${input.apiKey}` },
      body: JSON.stringify({
        model: input.model,
        messages: toGeminiMessages(input.system, input.messages, input.signatures),
        tools: toGeminiTools(input.tools),
        // The same low effort the planner asks of Claude.
        reasoning_effort: "low",
        max_completion_tokens: input.maxTokens,
        stream: true,
        stream_options: { include_usage: true },
      }),
      signal: AbortSignal.any([input.signal, startAbort.signal]),
    });
  } catch (err) {
    if (startAbort.signal.aborted && !input.signal.aborted)
      throw new GeminiError(`no answer within ${Math.round((input.firstByteTimeoutMs ?? FIRST_BYTE_TIMEOUT_MS) / 1000)} s`);
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok || !res.body) {
    const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
    throw new GeminiError(`HTTP ${res.status}${detail ? `: ${detail}` : ""}`, res.status);
  }

  let text = "";
  const calls: PartialCall[] = [];
  const byKey = new Map<string, PartialCall>();
  type Usage = { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
  // Filled in by the stream handler below.
  const state: { finish: string | null; usage: Usage | null } = { finish: null, usage: null };

  const handle = (data: string) => {
    if (data === "[DONE]") return;
    let chunk: {
      error?: { message?: string; code?: number };
      usage?: Usage;
      choices?: Array<{
        finish_reason?: string | null;
        delta?: {
          content?: string | null;
          tool_calls?: Array<{
            index?: number;
            id?: string;
            function?: { name?: string; arguments?: string | object };
            extra_content?: { google?: { thought_signature?: string } };
          }>;
        };
      }>;
    };
    try {
      chunk = JSON.parse(data);
    } catch {
      throw new GeminiError("unreadable stream chunk");
    }
    if (chunk.error) throw new GeminiError(chunk.error.message ?? "error in stream", chunk.error.code ?? null);
    if (chunk.usage) state.usage = chunk.usage;
    const choice = chunk.choices?.[0];
    if (!choice) return;
    if (choice.finish_reason) state.finish = choice.finish_reason;
    const delta = choice.delta;
    if (typeof delta?.content === "string" && delta.content) {
      text += delta.content;
      input.onText(delta.content);
    }
    for (const tc of delta?.tool_calls ?? []) {
      // A call can arrive whole or in pieces; pieces share an index or an id.
      const key = typeof tc.index === "number" ? `i${tc.index}` : tc.id ? `id:${tc.id}` : `n${calls.length}`;
      let call = byKey.get(key);
      if (!call) {
        call = { name: "", args: "" };
        byKey.set(key, call);
        calls.push(call);
      }
      if (tc.id) call.id = tc.id;
      if (tc.function?.name) call.name += tc.function.name;
      const args = tc.function?.arguments;
      if (typeof args === "string") call.args += args;
      else if (args && typeof args === "object") call.args = JSON.stringify(args);
      const signature = tc.extra_content?.google?.thought_signature;
      if (signature) call.signature = signature;
    }
  };

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line.startsWith("data:")) handle(line.slice(5).trim());
    }
    if (done) break;
  }
  const last = buffer.trim();
  if (last.startsWith("data:")) handle(last.slice(5).trim());

  const content: GeminiBlock[] = [];
  if (text.trim()) content.push({ type: "text", text });
  calls.forEach((call, i) => {
    if (!call.name) return;
    const id = safeId(call.id, `gemini_${Date.now().toString(36)}_${i}`);
    let parsed: unknown = {};
    try {
      parsed = call.args ? JSON.parse(call.args) : {};
    } catch {
      // Left empty: the tool's own validation tells the model what is missing.
    }
    if (call.signature) input.signatures.set(id, call.signature);
    content.push({ type: "tool_use", id, name: call.name, input: parsed });
  });

  const { finish, usage: u } = state;
  const hasTools = content.some((b) => b.type === "tool_use");
  const stopReason: GeminiReply["stopReason"] =
    finish === "content_filter" ? "refusal" : finish === "length" ? "max_tokens" : hasTools ? "tool_use" : "end_turn";
  if (content.length === 0 && stopReason === "end_turn") throw new GeminiError(`empty reply (finish: ${finish ?? "none"})`);

  const prompt = u?.prompt_tokens ?? 0;
  const cached = u?.prompt_tokens_details?.cached_tokens ?? 0;
  // Thinking is billed as output; the total counts it when completion_tokens does not.
  const output = Math.max(u?.completion_tokens ?? 0, (u?.total_tokens ?? 0) - prompt);
  return { content, stopReason, usage: { input: Math.max(0, prompt - cached), output, cacheRead: cached } };
}
