import { NextResponse } from "next/server";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { loadDestinations } from "@/lib/planner/data";
import { runPlannerTurn } from "@/lib/planner/run";
import { backupModel, plannerModel, type PlannerModel } from "@/lib/planner/model";
import { GeminiError } from "@/lib/planner/gemini";
import {
  createSession,
  hashIp,
  loadMessages,
  MAX_STORED_MESSAGES,
  recentUsage,
  sessionExists,
  touchSession,
} from "@/lib/planner/session";
import type { PlannerEvent } from "@/lib/planner/types";

// The AI trip planner. POST { sessionId?, message } and read back NDJSON,
// one PlannerEvent per line. The conversation itself lives in Supabase; the
// browser only holds the session id.

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_BODY_BYTES = 8 * 1024;

/** New plans per address per hour. */
const PLANS_PER_HOUR = 10;
/** Guest messages per address per hour, refinements included. */
const TURNS_PER_HOUR = 30;
/** Guest messages in one conversation before we ask for a fresh start. */
const TURNS_PER_SESSION = 25;

const bodySchema = z.object({
  sessionId: z.string().uuid().optional(),
  message: z.string().trim().min(1, "Tell us a little about your trip").max(2000, "Please keep it under 2,000 characters"),
  /** Refs the guest took off the latest plan's cards; only refs the tools returned are used. */
  removed: z
    .object({
      experiences: z.array(z.string().max(200)).max(30).default([]),
      transfers: z.array(z.string().max(200)).max(20).default([]),
    })
    .optional(),
});

const tooMany = (retryAfterSeconds: number) =>
  NextResponse.json(
    { error: "You've planned a lot this hour. Please try again a little later, or write to us directly." },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );

/**
 * For a model called through Vercel AI Gateway: AI_GATEWAY_API_KEY if set,
 * else the OIDC token Vercel adds to each request to a function (or, in local
 * development, the one `vercel env pull` writes).
 */
function gatewayToken(req: Request): string | undefined {
  return (
    process.env.AI_GATEWAY_API_KEY ||
    (process.env.VERCEL ? req.headers.get("x-vercel-oidc-token") : null) ||
    process.env.VERCEL_OIDC_TOKEN ||
    undefined
  );
}

export async function POST(req: Request) {
  // Claude unless PLANNER_MODEL names another model; Claude Haiku stands in
  // when it fails (see lib/planner/model.ts). Each key goes only to its own API.
  const primary = plannerModel(process.env.PLANNER_MODEL);
  const backup = backupModel(primary, process.env.PLANNER_BACKUP_MODEL);
  const uses = (provider: PlannerModel["provider"]) => primary.provider === provider || backup?.provider === provider;
  const anthropicKey = uses("anthropic") ? process.env.ANTHROPIC_API_KEY : undefined;
  const aiGatewayToken = uses("gateway") ? gatewayToken(req) : undefined;
  const geminiKey = uses("google") ? process.env.GEMINI_API_KEY : undefined;
  const ready = (m: PlannerModel) =>
    m.provider === "anthropic" ? Boolean(anthropicKey) : m.provider === "gateway" ? Boolean(aiGatewayToken) : Boolean(geminiKey);
  const credentialName = (m: PlannerModel) =>
    m.provider === "anthropic" ? "ANTHROPIC_API_KEY" : m.provider === "gateway" ? "AI_GATEWAY_API_KEY or a Vercel OIDC token" : "GEMINI_API_KEY";
  if (!ready(primary) && !(backup && ready(backup))) {
    console.error(
      `[planner] ${primary.id} needs ${credentialName(primary)}` +
        (backup ? `, and the backup ${backup.id} needs ${credentialName(backup)}` : "") +
        "; neither is set",
    );
    return NextResponse.json({ error: "The planner is not available right now." }, { status: 503 });
  }

  const ip = clientIp(req);
  // First line of defence, per instance. The database check below is the
  // one that holds across instances.
  const fast = rateLimit(`planner:${ip}`, TURNS_PER_HOUR, 60 * 60 * 1000);
  if (!fast.ok) return tooMany(fast.retryAfterSeconds);

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Request is too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  }
  const { message, removed } = parsed.data;

  const ipHash = hashIp(ip);
  let sessionId = parsed.data.sessionId;
  let history;
  let destinations;
  try {
    const usage = await recentUsage(ipHash);
    if (usage.turns >= TURNS_PER_HOUR) return tooMany(15 * 60);

    if (sessionId && !(await sessionExists(sessionId))) sessionId = undefined;
    if (!sessionId) {
      if (usage.sessions >= PLANS_PER_HOUR) return tooMany(30 * 60);
      sessionId = await createSession(ipHash);
    }
    history = await loadMessages(sessionId);
    destinations = await loadDestinations();
  } catch (err) {
    console.error("[planner] storage unavailable:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "The planner is not available right now." }, { status: 503 });
  }

  const guestTurns = history.filter((m) => m.role === "user" && isGuestTurn(m.content)).length;
  if (guestTurns >= TURNS_PER_SESSION || history.length >= MAX_STORED_MESSAGES - 20) {
    return NextResponse.json(
      { error: "This conversation is getting long. Start a new plan, or request this one and we'll take it from here.", code: "session_full" },
      { status: 409 },
    );
  }

  const id = sessionId;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: PlannerEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // The browser went away; the turn is still saved as it runs.
        }
      };
      send({ type: "session", sessionId: id });
      try {
        await runPlannerTurn({
          sessionId: id,
          history,
          guestMessage: message,
          removed,
          destinations,
          send,
          signal: req.signal,
          model: primary,
          backup,
          env: {
            ANTHROPIC_API_KEY: anthropicKey,
            AI_GATEWAY_TOKEN: aiGatewayToken,
            GEMINI_API_KEY: geminiKey,
            LITEAPI_KEY: process.env.LITEAPI_KEY,
            LITEAPI_WHITELABEL_URL: process.env.LITEAPI_WHITELABEL_URL,
            LITEAPI_MARGIN_PERCENT: process.env.LITEAPI_MARGIN_PERCENT,
            VIATOR_API_KEY: process.env.VIATOR_API_KEY,
          },
        });
        await touchSession(id, guestTurns + 1);
      } catch (err) {
        console.error("[planner] turn failed:", err instanceof Error ? `${err.name}: ${err.message}` : err);
        const busy =
          err instanceof Anthropic.RateLimitError ||
          (err instanceof Anthropic.APIError && err.status === 529) ||
          (err instanceof GeminiError && (err.status === 429 || err.status === 503));
        send({
          type: "error",
          message: busy
            ? "Our concierge is very busy at the moment. Please try again in a minute."
            : "Something went wrong on our side. Please try again.",
          retryable: true,
        });
      } finally {
        send({ type: "done" });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      // Stops proxies buffering the stream into one late chunk.
      "X-Accel-Buffering": "no",
    },
  });
}

/** A stored user row the guest typed, as opposed to one carrying tool results. */
function isGuestTurn(content: unknown): boolean {
  return Array.isArray(content) && content.some((b) => (b as { type?: string })?.type === "text");
}
