"use client";

import { useCallback, useRef, useState } from "react";
import type { Plan, PlannerEvent } from "@/lib/planner/types";

export type ToolStatus = { label: string; status: "running" | "done" | "failed" };

/** Refs the guest took off the latest plan, sent with their next message. */
export type RemovedItems = { experiences: string[]; transfers: string[] };

export type ChatMessage =
  | { id: number; role: "guest"; text: string }
  | {
      id: number;
      role: "concierge";
      text: string;
      tools: ToolStatus[];
      plan: Plan | null;
      error: { message: string; retryable: boolean } | null;
      done: boolean;
    };

/**
 * The planner conversation in the browser. Holds only what is on screen and
 * the session id; the conversation the model sees lives on the server.
 */
export function usePlannerChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const abortRef = useRef<AbortController | null>(null);
  // Read inside send without making it depend on state that changes on
  // every streamed delta.
  const sessionRef = useRef<string | null>(null);
  const busyRef = useRef(false);

  const updateLast = useCallback((fn: (m: Extract<ChatMessage, { role: "concierge" }>) => Partial<Extract<ChatMessage, { role: "concierge" }>>) => {
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (!last || last.role !== "concierge") return prev;
      return [...prev.slice(0, -1), { ...last, ...fn(last) }];
    });
  }, []);

  const send = useCallback(
    async (text: string, removed?: RemovedItems) => {
      const message = text.trim();
      if (!message || busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);

      setMessages((prev) => [
        ...prev,
        { id: nextId.current++, role: "guest", text: message },
        { id: nextId.current++, role: "concierge", text: "", tools: [], plan: null, error: null, done: false },
      ]);

      const controller = new AbortController();
      abortRef.current = controller;
      const fail = (msg: string, retryable = true) => updateLast(() => ({ error: { message: msg, retryable }, done: true }));

      try {
        const res = await fetch("/api/planner", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message,
            ...(sessionRef.current ? { sessionId: sessionRef.current } : {}),
            ...(removed && (removed.experiences.length || removed.transfers.length) ? { removed } : {}),
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          if (data?.code === "session_full") {
            sessionRef.current = null;
            setSessionId(null);
          }
          fail(data?.error ?? "Something went wrong. Please try again.", res.status !== 400);
          return true;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let finished = false;

        const handle = (event: PlannerEvent) => {
          switch (event.type) {
            case "session":
              sessionRef.current = event.sessionId;
              setSessionId(event.sessionId);
              break;
            case "text":
              updateLast((m) => ({ text: m.text + event.delta }));
              break;
            case "tool":
              updateLast((m) => {
                const tools = [...m.tools];
                const i = tools.findIndex((t) => t.label === event.label && t.status === "running");
                if (event.status === "skipped") {
                  // The model's own slip, already being corrected: drop the step.
                  if (i !== -1) tools.splice(i, 1);
                } else if (event.status === "running" || i === -1) tools.push({ label: event.label, status: event.status });
                else tools[i] = { label: event.label, status: event.status };
                return { tools };
              });
              break;
            case "plan":
              updateLast(() => ({ plan: event.plan }));
              break;
            case "error":
              updateLast(() => ({ error: { message: event.message, retryable: event.retryable } }));
              break;
            case "done":
              finished = true;
              updateLast(() => ({ done: true }));
              break;
          }
        };

        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline: number;
          while ((newline = buffer.indexOf("\n")) !== -1) {
            const line = buffer.slice(0, newline).trim();
            buffer = buffer.slice(newline + 1);
            if (!line) continue;
            try {
              handle(JSON.parse(line) as PlannerEvent);
            } catch {
              // A malformed line is skipped; the rest of the stream still renders.
            }
          }
        }
        if (!finished) fail("The connection was interrupted. Please try again.");
      } catch (err) {
        if (controller.signal.aborted) updateLast(() => ({ done: true }));
        else fail(err instanceof TypeError ? "You seem to be offline. Please check your connection." : "Something went wrong. Please try again.");
      } finally {
        abortRef.current = null;
        busyRef.current = false;
        setBusy(false);
      }
      return true;
    },
    [updateLast],
  );

  /**
   * "Try again": takes the failed exchange off the screen and sends the same
   * words again, so the guest does not see their message twice. The server
   * keeps the failed turn, so whatever it had already found can be reused.
   */
  const retry = useCallback(
    (text: string) => {
      if (busyRef.current) return Promise.resolve(false);
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        const guest = prev[prev.length - 2];
        return last?.role === "concierge" && last.error && guest?.role === "guest" ? prev.slice(0, -2) : prev;
      });
      return send(text);
    },
    [send],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    sessionRef.current = null;
    setSessionId(null);
    setMessages([]);
  }, []);

  const latestPlan = [...messages].reverse().find((m): m is Extract<ChatMessage, { role: "concierge" }> => m.role === "concierge" && !!m.plan)?.plan ?? null;

  return { messages, sessionId, busy, send, retry, stop, reset, latestPlan };
}
