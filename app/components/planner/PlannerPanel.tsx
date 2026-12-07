"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { usePlannerChat, type ChatMessage } from "./usePlannerChat";
import PlanView from "./PlanView";
import EnquiryForm from "./EnquiryForm";
import { PLANNER_EXAMPLES, PLANNER_REFINEMENTS } from "./examples";

const label = "text-[10px] font-bold uppercase tracking-[2px]";
const chip =
  "border border-black bg-white px-3 py-2 text-[10px] font-bold uppercase tracking-[2px] text-black hover:bg-black hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none";

/** The model is asked for plain prose; strip the odd **bold** if it slips through. */
const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "");

/**
 * The trip planner panel: full screen on phones, a 520px side panel on
 * larger screens. Stays mounted after the first open, so closing and
 * reopening keeps the conversation.
 */
export default function PlannerPanel({
  isOpen,
  onClose,
  request,
}: {
  isOpen: boolean;
  onClose: () => void;
  request: { text: string; id: number } | null;
}) {
  const titleId = useId();
  const inputId = useId();
  const { messages, sessionId, busy, send, retry, stop, reset, latestPlan } = usePlannerChat();
  const [draft, setDraft] = useState("");
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const handledRequest = useRef(0);
  const stickToBottom = useRef(true);

  const submit = useCallback(
    async (text: string) => {
      const started = await send(text);
      if (started) {
        setDraft("");
        setEnquiryOpen(false);
        stickToBottom.current = true;
      }
    },
    [send],
  );

  // A prefill from the hero bar or a chip: sent once, as the guest's message.
  useEffect(() => {
    if (!isOpen || !request || request.id === handledRequest.current) return;
    handledRequest.current = request.id;
    if (busy) {
      // Never drop what they typed: leave it in the box to send next.
      queueMicrotask(() => setDraft(request.text));
      return;
    }
    const text = request.text;
    queueMicrotask(() => void submit(text));
  }, [isOpen, request, busy, submit]);

  // Open: lock the page behind, move focus in. Close: release.
  useEffect(() => {
    if (!isOpen) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(frame);
      root.style.overflow = previous;
    };
  }, [isOpen]);

  // Esc closes; Tab stays inside the dialog.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  // Follow the stream, unless the guest has scrolled up to read.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const lastGuestText = [...messages].reverse().find((m) => m.role === "guest")?.text;
  const latestPlanId = [...messages].reverse().find((m) => m.role === "concierge" && m.plan)?.id;

  return (
    <div
      className={`fixed inset-0 z-[90] ${isOpen ? "" : "pointer-events-none"}`}
      inert={!isOpen}
      aria-hidden={!isOpen}
      // Lenis must not hijack the wheel inside the panel.
      data-lenis-prevent
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close the trip planner"
        onClick={onClose}
        className={`absolute inset-0 w-full h-full bg-black/40 transition-opacity duration-300 ${isOpen ? "opacity-100" : "opacity-0"}`}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`absolute inset-y-0 right-0 w-full md:w-[520px] bg-white md:border-l-2 border-black flex flex-col transition-transform duration-300 ease-out ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <header className="flex items-center justify-between gap-4 px-5 h-16 border-b-2 border-black shrink-0">
          <h2 id={titleId} className="text-[11px] font-bold uppercase tracking-[3px]">
            ✦ Plan your trip
          </h2>
          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  reset();
                  setEnquiryOpen(false);
                  setDraft("");
                  inputRef.current?.focus();
                }}
                className={`${label} px-3 py-2 hover:bg-black hover:text-white transition-colors`}
              >
                New plan
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close the trip planner"
              className="w-10 h-10 flex items-center justify-center border-2 border-black hover:bg-black hover:text-white transition-colors"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div
          ref={scrollRef}
          onScroll={onScroll}
          role="log"
          aria-live="polite"
          aria-busy={busy}
          aria-label="Conversation with the HighTunis concierge"
          className="flex-1 overflow-y-auto overscroll-contain px-5 py-6"
        >
          {messages.length === 0 ? (
            <EmptyState onPick={(t) => void submit(t)} />
          ) : (
            <div className="flex flex-col gap-6">
              {messages.map((m) =>
                m.role === "guest" ? (
                  <div key={m.id} className="self-end max-w-[85%] bg-black text-white px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap">
                    {m.text}
                  </div>
                ) : (
                  <ConciergeMessage
                    key={m.id}
                    message={m}
                    onRetry={
                      lastGuestText && !busy && m.id === messages[messages.length - 1]?.id
                        ? () => {
                            stickToBottom.current = true;
                            void retry(lastGuestText);
                          }
                        : undefined
                    }
                    requestSlot={
                      m.plan && m.id === latestPlanId ? (
                        enquiryOpen && sessionId ? (
                          <EnquiryForm
                            sessionId={sessionId}
                            hasPartnerLinks={m.plan.totals.partnerLinksEur > 0}
                            onCancel={() => setEnquiryOpen(false)}
                          />
                        ) : null
                      ) : null
                    }
                    onRequest={m.plan && m.id === latestPlanId ? () => setEnquiryOpen(true) : undefined}
                  />
                ),
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t-2 border-black px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {latestPlan && !busy && (
            <div className="flex gap-2 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Refine the plan">
              {PLANNER_REFINEMENTS.map((r) => (
                <button key={r} type="button" onClick={() => void submit(r)} className={`${chip} whitespace-nowrap shrink-0`}>
                  {r}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(draft);
            }}
            className="flex border-2 border-black"
          >
            <label htmlFor={inputId} className="sr-only">
              {latestPlan ? "Refine your plan" : "Your dates and what you would love to do"}
            </label>
            <textarea
              id={inputId}
              ref={inputRef}
              rows={1}
              value={draft}
              maxLength={2000}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submit(draft);
                }
              }}
              placeholder={latestPlan ? "Refine: “cheaper”, “one more night in Tozeur”…" : "Tell us your dates and what you'd love to do…"}
              className="flex-1 min-w-0 resize-none bg-white px-4 py-3 text-[15px] leading-snug max-h-32 focus-visible:outline-offset-[-3px]"
            />
            {busy ? (
              <button
                type="button"
                onClick={stop}
                className="shrink-0 border-l-2 border-black px-5 text-[11px] font-bold uppercase tracking-[3px] hover:bg-black hover:text-white transition-colors focus-visible:outline-offset-[-3px]"
              >
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim()}
                className="shrink-0 bg-black text-white px-5 text-[11px] font-bold uppercase tracking-[3px] hover:bg-black/80 transition-colors disabled:opacity-40 focus-visible:outline-offset-[-3px]"
              >
                Send
              </button>
            )}
          </form>
          <p className="mt-2 text-[10px] text-black/50 leading-snug">
            AI concierge. Prices are indicative until HighTunis confirms them.
          </p>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="pt-4">
      <p className={label}>The HighTunis concierge</p>
      <p className="mt-4 text-2xl font-medium tracking-[-0.02em] leading-tight">Tell us when you are coming and what you would love to see and do.</p>
      <p className="mt-4 text-[15px] text-black/70 leading-relaxed">
        We will come back with a day-by-day plan, our own villas and dars first, with indicative prices you can refine. Nothing is booked until you ask us to.
      </p>
      <p className={`${label} mt-8 mb-3 text-black/60`}>Try</p>
      <ul className="flex flex-col items-start gap-2">
        {PLANNER_EXAMPLES.map((ex) => (
          <li key={ex}>
            <button type="button" onClick={() => onPick(ex)} className={chip}>
              {ex}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ConciergeMessage({
  message,
  onRetry,
  onRequest,
  requestSlot,
}: {
  message: Extract<ChatMessage, { role: "concierge" }>;
  onRetry?: () => void;
  onRequest?: () => void;
  requestSlot: React.ReactNode;
}) {
  const { text, tools, plan, error, done } = message;
  const waiting = !done && !text && tools.length === 0;

  return (
    <div className="flex flex-col">
      <p className={`${label} text-black/50 mb-2`}>Concierge</p>

      {waiting && (
        <div className="flex flex-col gap-2" aria-label="The concierge is thinking">
          <span className="sr-only">The concierge is thinking</span>
          <div className="h-3 w-3/4 bg-stone animate-pulse" />
          <div className="h-3 w-1/2 bg-stone animate-pulse" />
        </div>
      )}

      {tools.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1.5">
          {tools.map((t, i) => (
            <li key={`${t.label}-${i}`} className="flex items-center gap-2 text-xs text-black/70">
              <span aria-hidden="true" className={`inline-block w-2 h-2 ${t.status === "running" ? "bg-black animate-pulse" : t.status === "done" ? "bg-black" : "border border-black"}`} />
              <span>
                {t.label}
                {t.status === "running" ? "…" : t.status === "failed" ? " (unavailable, carrying on without it)" : ""}
              </span>
            </li>
          ))}
        </ul>
      )}

      {text && <div className="text-[15px] leading-relaxed whitespace-pre-wrap">{plain(text)}</div>}

      {plan && onRequest && (
        <>
          {/* The button gives way to the form once it is open. */}
          <PlanView plan={plan} onRequest={requestSlot ? undefined : onRequest} />
          {requestSlot}
        </>
      )}
      {plan && !onRequest && <p className="mt-3 text-xs text-black/50">An earlier version of your plan. The latest is below.</p>}

      {error && (
        <div role="alert" className="mt-3 border-2 border-black px-4 py-3">
          <p className="text-sm">{error.message}</p>
          {error.retryable && onRetry && (
            <button type="button" onClick={onRetry} className={`${chip} mt-3`}>
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
