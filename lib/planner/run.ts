// One guest turn of the planner: the model, the tools and the stream back to
// the panel. Called by app/api/planner/route.ts.

import Anthropic from "@anthropic-ai/sdk";
import type { Destination, PlannerEvent } from "./types.ts";
import { ledgerFromMessages } from "./ledger.ts";
import { CONCIERGE_PROMPT, destinationsPrompt, turnContext } from "./prompt.ts";
import { executeTool, PLANNER_TOOLS, toolLabel, type ToolOutcome } from "./tools.ts";
import { appendMessage, type StoredMessage } from "./session.ts";

export const PLANNER_MODEL = "claude-sonnet-5-5";

/** Guardrails for one guest turn. */
export const LIMITS = {
  maxRounds: 6,
  maxToolCalls: 12,
  maxOutputTokens: 16000,
  /** Whole turn, under the route's maxDuration of 60s. */
  deadlineMs: 50_000,
} as const;

type BetaMessageParam = Anthropic.Beta.BetaMessageParam;
type BetaToolResultBlockParam = Anthropic.Beta.BetaToolResultBlockParam;
type BetaToolUseBlock = Anthropic.Beta.BetaToolUseBlock;

export type RunTurnInput = {
  sessionId: string;
  history: StoredMessage[];
  guestMessage: string;
  destinations: Destination[];
  send: (event: PlannerEvent) => void;
  signal: AbortSignal;
  /** Where turns are saved. Defaults to Supabase; replaceable for tests. */
  append?: typeof appendMessage;
  env: {
    ANTHROPIC_API_KEY: string;
    LITEAPI_KEY?: string;
    LITEAPI_WHITELABEL_URL?: string;
    VIATOR_API_KEY?: string;
  };
};

export async function runPlannerTurn(input: RunTurnInput): Promise<void> {
  const { sessionId, send, env } = input;
  const append = input.append ?? appendMessage;
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1 });

  const deadline = AbortSignal.timeout(LIMITS.deadlineMs);
  const signal = AbortSignal.any([input.signal, deadline]);

  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: "text", text: CONCIERGE_PROMPT },
    { type: "text", text: destinationsPrompt(input.destinations), cache_control: { type: "ephemeral" } },
  ];

  const now = new Date();
  const today = now.toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });
  const guestTurn: StoredMessage = {
    role: "user",
    content: [
      { type: "text", text: turnContext(now) },
      { type: "text", text: input.guestMessage },
    ],
  };
  await append(sessionId, { ...guestTurn, isGuestTurn: true });

  const messages = [...input.history, guestTurn] as BetaMessageParam[];
  const ledger = ledgerFromMessages(messages);
  let toolCalls = 0;

  for (let round = 0; round < LIMITS.maxRounds; round++) {
    const stream = client.beta.messages.stream(
      {
        model: PLANNER_MODEL,
        max_tokens: LIMITS.maxOutputTokens,
        system,
        tools: PLANNER_TOOLS,
        messages,
        output_config: { effort: "medium" },
        // On a refusal, the API re-runs the request on a fallback model it
        // picks, so a guest is not left with nothing.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal },
    );
    stream.on("text", (delta) => send({ type: "text", delta }));

    let message: Anthropic.Beta.BetaMessage;
    try {
      message = await stream.finalMessage();
    } catch (err) {
      if (signal.aborted) {
        send({
          type: "error",
          message: deadline.aborted
            ? "This is taking longer than it should. Please try again, perhaps with one destination at a time."
            : "Stopped.",
          retryable: true,
        });
        return;
      }
      throw err;
    }

    messages.push({ role: "assistant", content: message.content });
    const toolUses = message.content.filter((b): b is BetaToolUseBlock => b.type === "tool_use");
    await append(sessionId, { role: "assistant", content: message.content, toolCalls: toolUses.length });

    if (message.stop_reason === "refusal") {
      send({ type: "error", message: "I'm not able to help with that request. Please try describing your trip differently.", retryable: false });
      return;
    }
    if (message.stop_reason === "pause_turn") continue;
    if (toolUses.length === 0) {
      if (message.stop_reason === "max_tokens") {
        send({ type: "error", message: "The reply was cut short. Please try again.", retryable: true });
      }
      return;
    }

    // Every tool_use needs a tool_result, even when we decline to run it,
    // or the conversation cannot continue on the next turn.
    const truncated = message.stop_reason === "max_tokens";
    const outcomes = await Promise.all(
      toolUses.map(async (use): Promise<ToolOutcome> => {
        const label = toolLabel(use.name, use.input, input.destinations);
        if (truncated) {
          return { content: JSON.stringify({ error: "Your tool input was cut off. Call it again with a shorter input." }), isError: true, label };
        }
        if (++toolCalls > LIMITS.maxToolCalls) {
          return {
            content: JSON.stringify({ error: "Search limit for this turn reached. Submit the best plan you can with the results you have." }),
            isError: true,
            label,
          };
        }
        send({ type: "tool", name: use.name, label, status: "running" });
        const outcome = await executeTool(use.name, use.input, { ledger, today, env });
        send({ type: "tool", name: use.name, label, status: outcome.isError ? "failed" : "done" });
        return outcome;
      }),
    );

    const results: BetaToolResultBlockParam[] = toolUses.map((use, i) => ({
      type: "tool_result",
      tool_use_id: use.id,
      content: outcomes[i]!.content,
      ...(outcomes[i]!.isError ? { is_error: true } : {}),
    }));
    const plan = outcomes.find((o) => o.plan)?.plan ?? null;

    messages.push({ role: "user", content: results });
    await append(sessionId, { role: "user", content: results, plan });
    if (plan) send({ type: "plan", plan });

    if (signal.aborted) {
      send({ type: "error", message: "This is taking longer than it should. Please try again.", retryable: true });
      return;
    }
  }

  send({
    type: "error",
    message: "I could not finish this plan in one go. Try asking for one part of the trip at a time.",
    retryable: true,
  });
}
