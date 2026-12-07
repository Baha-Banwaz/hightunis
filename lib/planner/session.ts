// Planner conversations in Supabase: one planner_sessions row, and an
// append-only list of planner_messages holding the exact content blocks.
//
// The conversation is rebuilt from here on every turn. The browser never
// sends history, so it cannot rewrite what the model saw, and thinking blocks
// come back byte for byte as the model produced them.

import { createHash } from "node:crypto";
import { supabaseAdmin } from "../supabase-admin.ts";
import type { Plan } from "./types.ts";

export type StoredMessage = { role: "user" | "assistant"; content: unknown };

export function hashIp(ip: string): string {
  // Salted, so the stored hash cannot be reversed by hashing all IPv4s.
  const salt = process.env.PLANNER_IP_SALT || process.env.ADMIN_SESSION_SECRET || "hightunis-planner";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

export class PlannerStoreError extends Error {}

export async function createSession(ipHash: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from("planner_sessions")
    .insert({ ip_hash: ipHash })
    .select("id")
    .single();
  if (error || !data) throw new PlannerStoreError(error?.message ?? "no session row returned");
  return data.id as string;
}

export async function sessionExists(id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("planner_sessions").select("id").eq("id", id).maybeSingle();
  if (error) throw new PlannerStoreError(error.message);
  return !!data;
}

export const MAX_STORED_MESSAGES = 400;

export async function loadMessages(sessionId: string): Promise<StoredMessage[]> {
  const { data, error } = await supabaseAdmin
    .from("planner_messages")
    .select("role, content")
    .eq("session_id", sessionId)
    .order("id", { ascending: true })
    .limit(MAX_STORED_MESSAGES);
  if (error) throw new PlannerStoreError(error.message);
  return (data ?? []) as StoredMessage[];
}

export async function appendMessage(
  sessionId: string,
  message: StoredMessage & { isGuestTurn?: boolean; plan?: Plan | null; toolCalls?: number },
): Promise<void> {
  const { error } = await supabaseAdmin.from("planner_messages").insert({
    session_id: sessionId,
    role: message.role,
    content: message.content,
    is_guest_turn: message.isGuestTurn ?? false,
    plan: message.plan ?? null,
    tool_calls: message.toolCalls ?? 0,
  });
  if (error) throw new PlannerStoreError(error.message);
}

export async function touchSession(sessionId: string, guestTurns: number): Promise<void> {
  await supabaseAdmin
    .from("planner_sessions")
    .update({ turn_count: guestTurns, last_active_at: new Date().toISOString() })
    .eq("id", sessionId);
}

/**
 * How much this address has used the planner in the last hour: new plans
 * started, and guest messages sent. Read from the database, so the limit
 * holds across serverless instances (the in-memory limiter does not).
 */
export async function recentUsage(ipHash: string): Promise<{ sessions: number; turns: number }> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data: sessions, error } = await supabaseAdmin
    .from("planner_sessions")
    .select("id, created_at")
    .eq("ip_hash", ipHash)
    .gte("last_active_at", since)
    .limit(200);
  if (error) throw new PlannerStoreError(error.message);
  const ids = (sessions ?? []).map((s) => s.id as string);
  const started = (sessions ?? []).filter((s) => (s.created_at as string) >= since).length;
  if (ids.length === 0) return { sessions: 0, turns: 0 };

  const { count, error: countError } = await supabaseAdmin
    .from("planner_messages")
    .select("id", { count: "exact", head: true })
    .in("session_id", ids)
    .eq("is_guest_turn", true)
    .gte("created_at", since);
  if (countError) throw new PlannerStoreError(countError.message);
  return { sessions: started, turns: count ?? 0 };
}

/** The most recent plan the server priced in this session, if any. */
export async function latestPlan(sessionId: string): Promise<Plan | null> {
  const { data, error } = await supabaseAdmin
    .from("planner_messages")
    .select("plan")
    .eq("session_id", sessionId)
    .not("plan", "is", null)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new PlannerStoreError(error.message);
  return (data?.plan as Plan | undefined) ?? null;
}
