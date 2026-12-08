"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowUp, Check, ChevronDown, Square, X } from "lucide-react";
import { usePlannerChat, type ChatMessage } from "./usePlannerChat";
import PlanView from "./PlanView";
import EnquiryForm from "./EnquiryForm";
import AiOrb from "./AiOrb";
import type { PlannerOrigin } from "./PlannerProvider";
import { PLANNER_EXAMPLES, PLANNER_PROMPTS, PLANNER_REFINEMENTS } from "./examples";
import { useTypewriter } from "./useTypewriter";
import type { TransportAddOn } from "@/lib/planner/types";

const label = "text-[10px] font-bold uppercase tracking-[2px]";
const chip =
  "rounded-full border border-black/12 bg-white px-4 py-2 text-[13px] font-medium text-black/80 hover:bg-black hover:text-white hover:border-black transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:!rounded-full";

/** The model is asked for plain prose; strip the odd **bold** if it slips through. */
const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "");

/** The minimised orb's box: 64px, 24px in from the bottom-right corner. */
const ORB_CLIP = "inset(calc(100% - 88px) 24px 24px calc(100% - 88px) round 32px)";
const OPEN_CLIP = "inset(0px 0px 0px 0px round 0px)";

/** Messages and the composer: a comfortable reading width. Plans get the full 1120px. */
const NARROW = "mx-auto w-full max-w-[760px]";

/**
 * The trip planner: a full-screen chat. It grows out of whatever opened it
 * (the hero bar's pill, or the orb), turning from dark to white as it fills
 * the screen. Closing only minimises it: it shrinks back into a black circle
 * in the bottom-right corner, where the orb button takes over, keeping the
 * conversation for when it is opened again. Stays mounted after the first
 * open.
 */
export default function PlannerPanel({
  isOpen,
  origin,
  onOpen,
  onClose,
  request,
}: {
  isOpen: boolean;
  origin: PlannerOrigin | null;
  onOpen: () => void;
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

  // The circle opens a frame after isOpen, so the closed circle (radius 0,
  // at the origin) is painted first and the open one transitions from it.
  // On the very first open the panel mounts already open; this is what
  // still gives it an opening animation.
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setExpanded(isOpen));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [isOpen]);
  const full = isOpen && expanded;
  const from = origin
    ? `inset(${origin.top}px ${origin.right}px ${origin.bottom}px ${origin.left}px round ${origin.radius}px)`
    : ORB_CLIP;
  const clipPath = full ? OPEN_CLIP : isOpen ? from : ORB_CLIP;

  // What the guest had seen when they minimised: a reply finished after that
  // puts a dot on the orb.
  const last = messages[messages.length - 1];
  const lastDone = last?.role === "concierge" && last.done;
  const signature = last ? `${last.id}:${lastDone ? 1 : 0}` : "";
  const [seen, setSeen] = useState("");
  const unseen = !isOpen && lastDone && signature !== seen;

  const orbRef = useRef<HTMLButtonElement>(null);
  const minimise = useCallback(
    (byKeyboard: boolean) => {
      setSeen(signature);
      onClose();
      // Focus follows the chat into the orb. Not back to the hero's input: on
      // a phone that would open the keyboard. Two frames: the orb is inert
      // until the closed state has rendered. The focus ring shows only when
      // the chat was closed from the keyboard, where it shows where focus went.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => orbRef.current?.focus({ preventScroll: true, focusVisible: byKeyboard } as FocusOptions)),
      );
    },
    [signature, onClose],
  );

  // The box empties the moment the message goes, not when the reply ends
  // (send resolves only once the whole reply has streamed). While a reply is
  // still coming, Enter does nothing and the text stays.
  const submit = useCallback(
    (text: string) => {
      if (!text.trim() || busy) return;
      setDraft("");
      setEnquiryOpen(false);
      stickToBottom.current = true;
      void send(text).then((started) => {
        if (!started) setDraft((current) => current || text);
      });
    },
    [busy, send],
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
    queueMicrotask(() => submit(text));
  }, [isOpen, request, busy, submit]);

  // Open: lock the page behind, move focus in. Close: release.
  // On <body>, not <html>: body's overflow is carried to the viewport only
  // while <html> has none of its own. Hidden on <html> made <body> (which
  // has overflow-x: hidden) its own scroll box, and the homepage's sticky
  // hero then slid away behind the navbar while the chat opened and closed.
  useEffect(() => {
    if (!isOpen) return;
    const root = document.body;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(frame);
      root.style.overflow = previous;
    };
  }, [isOpen]);

  // Esc minimises; Tab stays inside the dialog.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        minimise(true);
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
      const lastEl = focusable[focusable.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, minimise]);

  const latestPlanId = [...messages].reverse().find((m) => m.role === "concierge" && m.plan)?.id;
  const scrolledToPlan = useRef<number | undefined>(undefined);

  // Follow the stream, unless the guest has scrolled up to read. A new plan
  // is the exception: it opens at its top, Day 1 first, instead of the end.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (latestPlanId !== undefined && latestPlanId !== scrolledToPlan.current) {
      const start = el.querySelector<HTMLElement>(`[data-plan-start="${latestPlanId}"]`);
      if (start) {
        scrolledToPlan.current = latestPlanId;
        stickToBottom.current = false;
        const top = start.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 16;
        const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
        return;
      }
    }
    if (stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, latestPlanId]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const lastGuestText = [...messages].reverse().find((m) => m.role === "guest")?.text;

  // Transport chosen on the latest plan's day cards: add-ons switched on, and
  // the plan's own drives switched off. Kept with the plan they were chosen
  // on, so a new plan starts with none.
  type Chosen = { planId: number | undefined; list: TransportAddOn[]; removed: string[] };
  const [chosen, setChosen] = useState<Chosen>({ planId: undefined, list: [], removed: [] });
  const current = chosen.planId === latestPlanId ? chosen : { planId: latestPlanId, list: [], removed: [] };
  const addOns = current.list;
  const removedTransfers = current.removed;
  const toggleAddOn = useCallback(
    (addOn: TransportAddOn) =>
      setChosen((prev) => {
        const base = prev.planId === latestPlanId ? prev : { planId: latestPlanId, list: [], removed: [] };
        const has = base.list.some((a) => a.kind === addOn.kind && a.date === addOn.date);
        return {
          ...base,
          list: has ? base.list.filter((a) => !(a.kind === addOn.kind && a.date === addOn.date)) : [...base.list, addOn],
        };
      }),
    [latestPlanId],
  );
  const toggleTransfer = useCallback(
    (ref: string) =>
      setChosen((prev) => {
        const base = prev.planId === latestPlanId ? prev : { planId: latestPlanId, list: [], removed: [] };
        return { ...base, removed: base.removed.includes(ref) ? base.removed.filter((r) => r !== ref) : [...base.removed, ref] };
      }),
    [latestPlanId],
  );

  // Example trips type themselves into the empty box until there is a plan.
  const prompt = useTypewriter(PLANNER_PROMPTS, full && !draft && !latestPlan);
  const orbNote = busy ? "Planning your trip…" : unseen ? "Your reply is ready" : null;

  return (
    <>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        inert={!isOpen}
        aria-hidden={!isOpen}
        // Lenis must not hijack the wheel inside the chat.
        data-lenis-prevent
        style={{ clipPath, WebkitClipPath: clipPath }}
        // Opening, the shape first jumps to the opener's (no transition),
        // then grows from there.
        className={`fixed inset-0 z-[90] ease-[cubic-bezier(0.65,0,0.35,1)] ${
          full ? "bg-white" : "bg-black"
        } ${
          isOpen && !full
            ? "transition-none"
            : isOpen
              ? "transition-[clip-path,background-color] duration-[650ms]"
              : "transition-[clip-path,background-color] duration-500 pointer-events-none"
        }`}
      >
        {/* The chat itself fades in once the shape has mostly grown, and out
            first when it shrinks. */}
        <div
          className={`h-full flex flex-col transition-opacity ${
            full ? "opacity-100 duration-300 delay-300" : "opacity-0 duration-150"
          }`}
        >
        <header className="shrink-0 h-16 md:h-20 px-4 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AiOrb size={30} busy={busy} />
            <h2 id={titleId} className="text-[15px] font-medium tracking-[-0.01em]">
              HighTunis concierge
            </h2>
          </div>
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
                className="h-10 rounded-full border border-black/12 px-4 text-[13px] font-medium hover:bg-black hover:text-white hover:border-black transition-colors focus-visible:!rounded-full"
              >
                New plan
              </button>
            )}
            <button
              type="button"
              // detail 0: activated with Enter or Space, not a pointer.
              onClick={(e) => minimise(e.detail === 0)}
              aria-label="Minimise the trip planner"
              title="Minimise. Your conversation stays."
              className="w-10 h-10 rounded-full bg-black/[0.06] flex items-center justify-center hover:bg-black hover:text-white transition-colors focus-visible:!rounded-full"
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
          className="flex-1 overflow-y-auto overscroll-contain"
        >
          <div className="mx-auto w-full max-w-[1120px] min-h-full px-5 md:px-8 py-6 flex flex-col">
            {messages.length === 0 ? (
              <EmptyState onPick={(t) => submit(t)} />
            ) : (
              <div className="flex flex-col gap-7">
                {messages.map((m) =>
                  m.role === "guest" ? (
                    <div key={m.id} className={`${NARROW} flex justify-end`}>
                      <div className="max-w-[85%] rounded-[22px] rounded-br-md bg-black text-white px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap">
                        {m.text}
                      </div>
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
                              addOns={addOns}
                              removedTransfers={m.plan.transfers.filter((t) => removedTransfers.includes(t.ref))}
                              onCancel={() => setEnquiryOpen(false)}
                            />
                          ) : null
                        ) : null
                      }
                      onRequest={m.plan && m.id === latestPlanId ? () => setEnquiryOpen(true) : undefined}
                      addOns={addOns}
                      onToggleAddOn={toggleAddOn}
                      removedTransfers={removedTransfers}
                      onToggleTransfer={toggleTransfer}
                    />
                  ),
                )}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 px-4 md:px-8 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className={NARROW}>
            {latestPlan && !busy && (
              <div className="flex gap-2 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Refine the plan">
                {PLANNER_REFINEMENTS.map((r) => (
                  <button key={r} type="button" onClick={() => submit(r)} className={`${chip} whitespace-nowrap shrink-0`}>
                    {r}
                  </button>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit(draft);
              }}
              className="flex items-end gap-2 rounded-[28px] border border-black/10 bg-white pl-2.5 pr-2 py-2 shadow-[0_12px_40px_-14px_rgba(0,0,0,0.28)] transition-colors has-[textarea:focus-visible]:border-black"
            >
              <AiOrb size={38} busy={busy} className="self-center" />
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
                    submit(draft);
                  }
                }}
                placeholder={latestPlan ? "Refine: “cheaper”, “one more night in Tozeur”…" : prompt}
                className="flex-1 min-w-0 self-center resize-none bg-transparent px-1 py-2 text-[16px] leading-snug max-h-40 [field-sizing:content] placeholder:text-black/40 focus-visible:!outline-none focus-visible:!shadow-none"
              />
              {busy ? (
                <button
                  type="button"
                  onClick={stop}
                  aria-label="Stop"
                  className="shrink-0 w-11 h-11 rounded-full border border-black/15 flex items-center justify-center hover:bg-black hover:text-white transition-colors focus-visible:!rounded-full"
                >
                  <Square size={14} fill="currentColor" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="Send"
                  className="shrink-0 w-11 h-11 rounded-full bg-black text-white flex items-center justify-center hover:bg-black/80 transition-colors disabled:opacity-25 focus-visible:!rounded-full"
                >
                  <ArrowUp size={20} strokeWidth={2.25} aria-hidden="true" />
                </button>
              )}
            </form>
            <p className="mt-2 text-center text-[11px] text-black/45 leading-snug">
              AI concierge. Prices are indicative until HighTunis confirms them.
            </p>
          </div>
        </div>
        </div>
      </div>

      {/* Minimised: the orb. It appears exactly where the chat has shrunk to
          a black circle, so it seems to become the orb; it opens it again. */}
      <div
        className={`fixed bottom-6 right-6 z-[95] flex items-center gap-3 transition-opacity ${
          isOpen ? "opacity-0 duration-100 pointer-events-none" : "opacity-100 duration-200 delay-[420ms]"
        }`}
        inert={isOpen}
      >
        {orbNote && (
          <span aria-hidden="true" className="hidden sm:block rounded-full bg-black text-white px-4 py-2 text-[13px] font-medium shadow-lg">
            {orbNote}
          </span>
        )}
        <button
          ref={orbRef}
          type="button"
          onClick={onOpen}
          aria-label={`Open the trip planner${orbNote ? `: ${orbNote}` : ""}`}
          aria-haspopup="dialog"
          className="relative w-16 h-16 rounded-full bg-black flex items-center justify-center shadow-[0_14px_36px_-10px_rgba(0,0,0,0.55)] hover:scale-105 active:scale-95 transition-transform focus-visible:!rounded-full"
        >
          <AiOrb size={56} busy={busy} />
          {unseen && <span aria-hidden="true" className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-[#ff5fa2] ring-2 ring-white" />}
        </button>
      </div>
    </>
  );
}

function EmptyState({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="my-auto py-10 flex flex-col items-center text-center">
      <AiOrb size={72} />
      <p className={`${label} mt-6 text-black/50`}>The HighTunis concierge</p>
      <p className="mt-3 text-[28px] md:text-[40px] font-medium tracking-[-0.03em] leading-[1.05]">Where would you like to go?</p>
      <p className="mt-4 max-w-[30rem] text-[15px] text-black/60 leading-relaxed">
        Tell us when you are coming and what you would love to see and do. We come back with a day-by-day plan, our own villas and dars first, with
        indicative prices you can refine. Nothing is booked until you ask us to.
      </p>
      <ul className="mt-8 flex flex-wrap justify-center gap-2">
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

/** While the concierge works: what it is doing right now, said with a shimmer. */
const THINKING = ["Reading your wishes…", "Sketching your route…", "Checking stays and prices…"];

function Thinking({ running, writing }: { running: string | undefined; writing: boolean }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (running || writing) return;
    const id = setInterval(() => setTick((t) => t + 1), 2600);
    return () => clearInterval(id);
  }, [running, writing]);
  const status = running ? `${running}…` : writing ? "Writing your plan…" : THINKING[tick % THINKING.length]!;
  return (
    <div className="flex items-center gap-3 mb-3">
      <AiOrb size={36} busy />
      {/* Announced once, plainly; the moving line is for the eyes. */}
      <span className="sr-only">The concierge is working on your plan</span>
      <span key={status} aria-hidden="true" className="ai-shimmer ai-step-in text-[15px] font-medium">
        {status}
      </span>
    </div>
  );
}

type Tool = Extract<ChatMessage, { role: "concierge" }>["tools"][number];

function StepIcon({ status }: { status: Tool["status"] }) {
  if (status === "done") return <Check size={14} strokeWidth={2.5} className="text-[#1f4fd1] shrink-0" aria-hidden="true" />;
  return (
    <span aria-hidden="true" className="w-3.5 flex justify-center shrink-0">
      {status === "running" ? (
        <span className="w-2 h-2 rounded-full bg-[#1f4fd1] animate-pulse" />
      ) : (
        <span className="w-2 h-[1.5px] rounded-full bg-black/30" />
      )}
    </span>
  );
}

function StepList({ tools }: { tools: Tool[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {tools.map((t, i) => (
        <li key={`${t.label}-${i}`} className={`ai-step-in flex items-center gap-2 text-[13px] ${t.status === "failed" ? "text-black/35" : "text-black/60"}`}>
          <StepIcon status={t.status} />
          <span>{t.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** How many finished steps show under the status line while it works. */
const RECENT_STEPS = 3;

/**
 * What the concierge looked at. While it works: the last few finished
 * steps under the status line. Once done: one line that opens into the list.
 * A source that did not answer is simply muted; the reply already says when
 * HighTunis will arrange that part.
 */
function Steps({ tools, done }: { tools: Tool[]; done: boolean }) {
  const finished = tools.filter((t) => t.status !== "running");
  if (finished.length === 0) return null;
  if (!done) {
    const hidden = finished.length - RECENT_STEPS;
    return (
      <div className="mb-3 pl-[48px] flex flex-col gap-1.5">
        {hidden > 0 && <p className="text-[12px] text-black/40">+{hidden} more</p>}
        <StepList tools={finished.slice(-RECENT_STEPS)} />
      </div>
    );
  }
  return (
    <details className="group mb-3">
      <summary className="inline-flex items-center gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-full text-[13px] text-black/55 hover:text-black transition-colors focus-visible:!rounded-full">
        <Check size={14} strokeWidth={2.5} className="text-[#1f4fd1]" aria-hidden="true" />
        Checked {finished.length} source{finished.length === 1 ? "" : "s"}
        <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="mt-2 pl-1">
        <StepList tools={finished} />
      </div>
    </details>
  );
}

/**
 * The reply as paragraphs, with lines that start with "- " shown as a list:
 * the model writes plain text, and sometimes a short list of stops.
 */
function ReplyText({ text }: { text: string }) {
  const bullet = /^\s*[-•]\s+/;
  return (
    <div className="text-[16px] leading-relaxed flex flex-col gap-3">
      {plain(text)
        .split(/\n{2,}/)
        .filter((block) => block.trim())
        .flatMap((block, b) => {
          // Consecutive bullet lines become one list; other lines stay a paragraph.
          const groups: { list: boolean; lines: string[] }[] = [];
          for (const line of block.split("\n")) {
            const list = bullet.test(line);
            const last = groups[groups.length - 1];
            if (last && last.list === list) last.lines.push(line);
            else groups.push({ list, lines: [line] });
          }
          return groups.map((g, i) =>
            g.list ? (
              <ul key={`${b}-${i}`} className="flex flex-col gap-1.5">
                {g.lines.map((line, j) => (
                  <li key={j} className="flex gap-2.5">
                    <span aria-hidden="true" className="mt-[11px] w-1.5 h-1.5 rounded-full bg-[#1f4fd1] shrink-0" />
                    <span>{line.replace(bullet, "")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p key={`${b}-${i}`} className="whitespace-pre-wrap">
                {g.lines.join("\n")}
              </p>
            ),
          );
        })}
    </div>
  );
}

function ConciergeMessage({
  message,
  onRetry,
  onRequest,
  requestSlot,
  addOns,
  onToggleAddOn,
  removedTransfers,
  onToggleTransfer,
}: {
  message: Extract<ChatMessage, { role: "concierge" }>;
  onRetry?: () => void;
  onRequest?: () => void;
  requestSlot: React.ReactNode;
  addOns: TransportAddOn[];
  onToggleAddOn: (addOn: TransportAddOn) => void;
  removedTransfers: string[];
  onToggleTransfer: (ref: string) => void;
}) {
  const { text, tools, plan, error, done } = message;
  const running = [...tools].reverse().find((t) => t.status === "running")?.label;

  return (
    <div className="flex flex-col">
      <div className={NARROW}>
        {done ? (
          <p className={`${label} text-black/45 mb-2 flex items-center gap-2`}>
            <AiOrb size={16} />
            Concierge
          </p>
        ) : (
          <Thinking running={running} writing={!!text} />
        )}

        {/* While working, the running step is the shimmer line. */}
        <Steps tools={tools} done={done} />

        {text && <ReplyText text={text} />}
      </div>

      {plan && onRequest && (
        <>
          {/* Wide: the days run side by side. The button gives way to the
              form once it is open. */}
          {/* Where the panel scrolls to when this plan arrives. */}
          <div data-plan-start={message.id} />
          <PlanView
            plan={plan}
            onRequest={requestSlot ? undefined : onRequest}
            addOns={addOns}
            onToggleAddOn={onToggleAddOn}
            removedTransfers={removedTransfers}
            onToggleTransfer={onToggleTransfer}
          />
          {requestSlot && <div className="w-full max-w-[760px]">{requestSlot}</div>}
        </>
      )}

      <div className={NARROW}>
        {plan && !onRequest && <p className="mt-3 text-xs text-black/50">An earlier version of your plan. The latest is below.</p>}

        {error && (
          <div role="alert" className="mt-3 rounded-2xl border border-black/15 px-4 py-3">
            <p className="text-sm">{error.message}</p>
            {error.retryable && onRetry && (
              <button type="button" onClick={onRetry} className={`${chip} mt-3`}>
                Try again
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
