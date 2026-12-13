// One guest turn of the planner: the model, the tools and the stream back to
// the panel. Called by app/api/planner/route.ts.

import Anthropic from "@anthropic-ai/sdk";
import type { Destination, PlannerEvent } from "./types.ts";
import { ledgerFromMessages } from "./ledger.ts";
import { CONCIERGE_PROMPT, destinationsPrompt, removedItemsNote, turnContext, type RemovedItems } from "./prompt.ts";
import { executeTool, PLANNER_TOOLS, toolLabel, type ToolOutcome } from "./tools.ts";
import { appendMessage, type StoredMessage } from "./session.ts";
import { AI_GATEWAY_BASE_URL, plannerModel, type PlannerModel } from "./model.ts";
import { geminiRound } from "./gemini.ts";

/** Guardrails for one guest turn. */
export const LIMITS = {
  maxRounds: 6,
  /** Searches per turn; submit_plan is never counted. A three-stop trip needs about 11. */
  maxToolCalls: 16,
  maxOutputTokens: 16000,
  /**
   * Whole turn, under the route's maxDuration of 120s. Gemini 4 Hydrogen
   * takes 15 to 30 s a round, so a plan can need most of a minute.
   */
  deadlineMs: 110_000,
} as const;

type BetaMessageParam = Anthropic.Beta.BetaMessageParam;
type BetaToolResultBlockParam = Anthropic.Beta.BetaToolResultBlockParam;
type BetaToolUseBlock = Anthropic.Beta.BetaToolUseBlock;
type BetaTool = Anthropic.Beta.BetaTool;

export type RunTurnInput = {
  sessionId: string;
  history: StoredMessage[];
  guestMessage: string;
  /** What the guest removed from the latest plan's cards since their last message. */
  removed?: RemovedItems;
  destinations: Destination[];
  send: (event: PlannerEvent) => void;
  signal: AbortSignal;
  /** Where turns are saved. Defaults to Supabase; replaceable for tests. */
  append?: typeof appendMessage;
  /** Defaults to Claude Sonnet 5.5, called directly. */
  model?: PlannerModel;
  /** Answers for the rest of the turn when `model` fails or declines. */
  backup?: PlannerModel | null;
  env: {
    /** For Claude called directly. */
    ANTHROPIC_API_KEY?: string;
    /** For a model called through Vercel AI Gateway: an API key or the deployment's OIDC token. */
    AI_GATEWAY_TOKEN?: string;
    /** For Gemini called directly. */
    GEMINI_API_KEY?: string;
    LITEAPI_KEY?: string;
    LITEAPI_WHITELABEL_URL?: string;
    LITEAPI_MARGIN_PERCENT?: string;
    VIATOR_API_KEY?: string;
  };
};

export type TurnUsage = { rounds: number; input: number; output: number; cacheRead: number; cacheWrite: number };

/** One line per guest turn for the server logs, priced at the model's list prices. */
export function usageLine(u: TurnUsage, model: PlannerModel = plannerModel(undefined)): string {
  const p = model.prices;
  const cost = p
    ? `, ≈ $${((u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1_000_000).toFixed(3)}`
    : "";
  const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
  return (
    `[planner] turn usage (${model.id}): ${u.rounds} round${u.rounds === 1 ? "" : "s"}, in ${k(u.input)} ` +
    `(cache read ${k(u.cacheRead)}, write ${k(u.cacheWrite)}), out ${k(u.output)}${cost}`
  );
}

/** Tokens per model that answered in a turn. */
type UsageByModel = Map<string, { model: PlannerModel; usage: TurnUsage }>;

export async function runPlannerTurn(input: RunTurnInput): Promise<void> {
  const usage: UsageByModel = new Map();
  try {
    await runTurn(input, usage);
  } finally {
    // One line per model per guest turn in the server logs, to keep an eye on cost.
    for (const { model, usage: u } of usage.values()) if (u.rounds > 0) console.info(usageLine(u, model));
  }
}

function clientFor(model: PlannerModel, env: RunTurnInput["env"]): Anthropic {
  if (model.provider === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) throw new Error("No Anthropic API key for " + model.id);
    return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1 });
  }
  // Never let the SDK fall back to ANTHROPIC_API_KEY here: that key must not
  // be sent to another host.
  if (!env.AI_GATEWAY_TOKEN) throw new Error("No AI Gateway credential for " + model.id);
  return new Anthropic({ authToken: env.AI_GATEWAY_TOKEN, baseURL: AI_GATEWAY_BASE_URL, maxRetries: 1 });
}

/**
 * The tools as each route takes them. Eager input streaming is an Anthropic
 * API feature, left off through the gateway; cache breakpoints are Claude's.
 */
function toolsFor(model: PlannerModel): BetaTool[] {
  if (!model.viaGateway) return PLANNER_TOOLS;
  return PLANNER_TOOLS.map((tool) => {
    const copy: BetaTool = { ...tool };
    delete copy.eager_input_streaming;
    if (!model.isClaude) delete copy.cache_control;
    return copy;
  });
}

/** Settings only some routes take. Effort is set on every route. */
function modelOptions(model: PlannerModel) {
  return {
    // Other models get the same low effort through the gateway, which maps
    // adaptive thinking and effort to the provider's own reasoning setting.
    ...(model.isClaude ? {} : { thinking: { type: "adaptive" as const } }),
    ...(model.viaGateway
      ? {}
      : {
          // Automatic caching of the conversation so far, on top of the
          // breakpoints on the tools and the system prompt: each later round,
          // and a refinement within five minutes, reads earlier messages from
          // the cache instead of paying full price for them again.
          cache_control: { type: "ephemeral" as const },
        }),
    ...(model.serverFallback
      ? {
          // On a refusal, the API re-runs the request on a fallback model it
          // picks, so a guest is not left with nothing.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default" as const,
        }
      : {}),
  };
}

type ToolUse = { id: string; name: string; input: unknown };

/** One model reply, in the stored (Anthropic) format, whichever model wrote it. */
type Round = {
  content: Anthropic.Beta.BetaContentBlockParam[];
  toolUses: ToolUse[];
  stopReason: string | null;
  usage: { input: number; output: number; cacheRead: number; cacheWrite: number };
};

type Responder = {
  model: PlannerModel;
  round: (messages: BetaMessageParam[], signal: AbortSignal, onText: (delta: string) => void) => Promise<Round>;
};

/** How to get one round from a model. Throws when its credential is missing. */
function responderFor(model: PlannerModel, env: RunTurnInput["env"], destinations: Destination[]): Responder {
  if (model.provider === "google") {
    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("No Gemini API key for " + model.id);
    const system = `${CONCIERGE_PROMPT}\n\n${destinationsPrompt(destinations)}`;
    // This turn's thought signatures, by tool-use id: Gemini wants them back.
    const signatures = new Map<string, string>();
    return {
      model,
      round: async (messages, signal, onText) => {
        const reply = await geminiRound({
          model: model.id,
          apiKey,
          system,
          tools: PLANNER_TOOLS,
          messages,
          maxTokens: LIMITS.maxOutputTokens,
          signatures,
          signal,
          onText,
        });
        return {
          content: reply.content,
          toolUses: reply.content.filter((b): b is Extract<typeof b, { type: "tool_use" }> => b.type === "tool_use"),
          stopReason: reply.stopReason,
          usage: { ...reply.usage, cacheWrite: 0 },
        };
      },
    };
  }

  const client = clientFor(model, env);
  const tools = toolsFor(model);
  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: "text", text: CONCIERGE_PROMPT },
    {
      type: "text",
      text: destinationsPrompt(destinations),
      ...(model.isClaude ? { cache_control: { type: "ephemeral" as const } } : {}),
    },
  ];
  return {
    model,
    round: async (messages, signal, onText) => {
      const stream = client.beta.messages.stream(
        {
          model: model.id,
          max_tokens: LIMITS.maxOutputTokens,
          system,
          tools,
          messages,
          // Low effort: the model still thinks when it needs to, but keeps it
          // short. Planning from search results needs little, and thinking is
          // billed as output.
          output_config: { effort: "low" },
          ...modelOptions(model),
        },
        { signal },
      );
      stream.on("text", onText);
      const message = await stream.finalMessage();
      return {
        content: message.content,
        toolUses: message.content.filter((b): b is BetaToolUseBlock => b.type === "tool_use"),
        stopReason: message.stop_reason,
        usage: {
          input: message.usage.input_tokens,
          output: message.usage.output_tokens,
          cacheRead: message.usage.cache_read_input_tokens ?? 0,
          cacheWrite: message.usage.cache_creation_input_tokens ?? 0,
        },
      };
    },
  };
}

const describe = (err: unknown) => (err instanceof Error ? `${err.name}: ${err.message}` : String(err)).slice(0, 300);

async function runTurn(input: RunTurnInput, usage: UsageByModel): Promise<void> {
  const { sessionId, send, env } = input;
  const append = input.append ?? appendMessage;
  const primary = input.model ?? plannerModel(undefined);
  const backup = input.backup ?? null;

  // The configured model answers; the backup takes over for the rest of the
  // turn when it is not set up, fails, or declines. Once per turn.
  let active: Responder;
  let switched = false;
  try {
    active = responderFor(primary, env, input.destinations);
  } catch (err) {
    if (!backup) throw err;
    console.error(`[planner] ${primary.id} is not set up (${describe(err)}); answering with ${backup.id}`);
    active = responderFor(backup, env, input.destinations);
    switched = true;
  }
  const switchToBackup = (reason: string): boolean => {
    if (switched || !backup) return false;
    let next: Responder;
    try {
      next = responderFor(backup, env, input.destinations);
    } catch (err) {
      console.error(`[planner] ${active.model.id} ${reason}, and the backup is not set up (${describe(err)})`);
      return false;
    }
    console.warn(`[planner] ${active.model.id} ${reason}; answering with ${backup.id}`);
    active = next;
    switched = true;
    return true;
  };

  const deadline = AbortSignal.timeout(LIMITS.deadlineMs);
  const signal = AbortSignal.any([input.signal, deadline]);

  const now = new Date();
  const today = now.toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });
  // Everything the tools returned so far; the guest's message adds nothing to it.
  const ledger = ledgerFromMessages(input.history);
  const removedNote = removedItemsNote(input.removed, ledger);
  const guestTurn: StoredMessage = {
    role: "user",
    content: [
      { type: "text", text: turnContext(now) },
      ...(removedNote ? [{ type: "text" as const, text: removedNote }] : []),
      { type: "text", text: input.guestMessage },
    ],
  };
  await append(sessionId, { ...guestTurn, isGuestTurn: true });

  const messages = [...input.history, guestTurn] as BetaMessageParam[];
  let toolCalls = 0;

  for (let round = 0; round < LIMITS.maxRounds; round++) {
    let reply: Round;
    try {
      reply = await active.round(messages, signal, (delta) => send({ type: "text", delta }));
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
      // The same round again, on the backup.
      if (switchToBackup(`failed (${describe(err)})`)) {
        round--;
        continue;
      }
      throw err;
    }

    const counted = usage.get(active.model.id) ?? { model: active.model, usage: { rounds: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
    usage.set(active.model.id, counted);
    counted.usage.rounds++;
    counted.usage.input += reply.usage.input;
    counted.usage.output += reply.usage.output;
    counted.usage.cacheRead += reply.usage.cacheRead;
    counted.usage.cacheWrite += reply.usage.cacheWrite;

    // A model without the API's own fallback hands a declined request to the backup.
    if (reply.stopReason === "refusal" && !active.model.serverFallback && switchToBackup("declined the request")) {
      round--;
      continue;
    }

    messages.push({ role: "assistant", content: reply.content });
    const toolUses = reply.toolUses;
    await append(sessionId, { role: "assistant", content: reply.content, toolCalls: toolUses.length });

    if (reply.stopReason === "refusal") {
      send({ type: "error", message: "I'm not able to help with that request. Please try describing your trip differently.", retryable: false });
      return;
    }
    if (reply.stopReason === "pause_turn") continue;
    if (toolUses.length === 0) {
      if (reply.stopReason === "max_tokens") {
        send({ type: "error", message: "The reply was cut short. Please try again.", retryable: true });
      }
      return;
    }

    // Every tool_use needs a tool_result, even when we decline to run it,
    // or the conversation cannot continue on the next turn.
    const truncated = reply.stopReason === "max_tokens";
    const outcomes = await Promise.all(
      toolUses.map(async (use): Promise<ToolOutcome> => {
        const label = toolLabel(use.name, use.input, input.destinations);
        if (truncated) {
          return { content: JSON.stringify({ error: "Your tool input was cut off. Call it again with a shorter input." }), isError: true, label };
        }
        const isPlan = use.name === "submit_plan";
        if (!isPlan && ++toolCalls > LIMITS.maxToolCalls) {
          return {
            content: JSON.stringify({ error: "Search limit for this turn reached. Submit the best plan you can with the results you have." }),
            isError: true,
            label,
          };
        }
        send({ type: "tool", name: use.name, label, status: "running" });
        const outcome = await executeTool(use.name, use.input, { ledger, today, env });
        if (outcome.inputError) {
          // The model's own slip, fixed on the next round: not a search the
          // guest needs to see, and not one that counts.
          if (!isPlan) toolCalls--;
          send({ type: "tool", name: use.name, label, status: "skipped" });
        } else {
          send({ type: "tool", name: use.name, label, status: outcome.isError ? "failed" : "done" });
        }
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
    if (plan) {
      send({ type: "plan", plan });
      // The plan is the answer, and its intro carries the model's note to
      // the guest: no further round just to write a sentence or two.
      return;
    }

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
