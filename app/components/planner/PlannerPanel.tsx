"use client";

import { memo, useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowUp, Globe2, Plane, Square, X } from "lucide-react";
import { usePlannerChat, type ChatMessage } from "./usePlannerChat";
import PlanView, { eur, shortDate } from "./PlanView";
import EnquiryForm from "./EnquiryForm";
import AiOrb from "./AiOrb";
import type { PlannerOrigin } from "./PlannerProvider";
import { PLANNER_PROMPTS } from "./examples";
import GlassLens, { useLensSupport } from "@/app/components/GlassLens";
import { useTypewriter } from "./useTypewriter";
import { Brand, brandSafe } from "@/app/components/Brand";
import type { Plan, TransportAddOn } from "@/lib/planner/types";

/** A secondary button in the conversation: a grey capsule. */
const secondary =
  "inline-flex items-center h-10 rounded-full bg-black/[0.06] px-4 text-[14px] font-semibold hover:bg-black/[0.1] transition-colors focus-visible:!rounded-full";

/*
 * Liquid Glass is for the functional layer only: the header's controls and
 * the composer float over the conversation, which scrolls beneath them, and
 * are the only glass here. Each is built from sibling layers, never glass on
 * glass: the frosted pane (bent by the SVG lens in Chromium), a white tint,
 * the edge where there is no lens, and the specular rim. Inside, the one
 * primary action (send) is a filled capsule, not more glass.
 */
const COMPOSER_RADIUS = 30;
const COMPOSER_LENS = "planner-composer-lens";
const COMPOSER_LENS_FILTER = `url(#${COMPOSER_LENS}) blur(10px) saturate(180%) brightness(1.04)`;

function GlassLayers({ lens, lensFilter, className }: { lens: boolean; lensFilter?: string; className: string }) {
  return (
    <>
      <div
        aria-hidden="true"
        className={`lg-pane lg-light absolute inset-0 ${className}`}
        style={lens && lensFilter ? { backdropFilter: lensFilter, WebkitBackdropFilter: lensFilter } : undefined}
      />
      <div aria-hidden="true" className={`absolute inset-0 bg-white/55 ${className}`} />
      {!(lens && lensFilter) && <div aria-hidden="true" className={`lg-edge absolute inset-0 ${className}`} />}
      <div aria-hidden="true" className={`lg-rim absolute inset-0 ${className}`} />
    </>
  );
}

/** The model is asked for plain prose; strip the odd **bold** if it slips through. */
const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "");

/** The minimised orb's box: 64px, 24px in from the bottom-right corner. */
const ORB_CLIP = "inset(calc(100% - 88px) 24px 24px calc(100% - 88px) round 32px)";
const OPEN_CLIP = "inset(0px 0px 0px 0px round 0px)";

/** What the guest changed on one plan's day cards (see PlannerPanel). */
type Chosen = { planId: number | undefined; list: TransportAddOn[]; removed: string[]; removedExperiences: string[] };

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
  const headerRef = useRef<HTMLElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const lens = useLensSupport();
  // The conversation scrolls under the composer; its last line stops above it.
  const [dockHeight, setDockHeight] = useState(140);
  useEffect(() => {
    const el = dockRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setDockHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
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

  const latestPlanId = messages.findLast((m) => m.role === "concierge" && m.plan)?.id;

  // What the guest changed on the latest plan's day cards: transport add-ons
  // switched on, the plan's own drives switched off, and experiences removed.
  // Kept with the plan they were chosen on, so a new plan starts with none.
  const [chosen, setChosen] = useState<Chosen>({ planId: undefined, list: [], removed: [], removedExperiences: [] });
  const current: Chosen = chosen.planId === latestPlanId ? chosen : { planId: latestPlanId, list: [], removed: [], removedExperiences: [] };
  const addOns = current.list;
  const removedTransfers = current.removed;
  const removedExperiences = current.removedExperiences;
  const toggleAddOn = useCallback(
    (addOn: TransportAddOn) =>
      setChosen((prev) => {
        const base: Chosen = prev.planId === latestPlanId ? prev : { planId: latestPlanId, list: [], removed: [], removedExperiences: [] };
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
        const base: Chosen = prev.planId === latestPlanId ? prev : { planId: latestPlanId, list: [], removed: [], removedExperiences: [] };
        return { ...base, removed: base.removed.includes(ref) ? base.removed.filter((r) => r !== ref) : [...base.removed, ref] };
      }),
    [latestPlanId],
  );
  const toggleExperience = useCallback(
    (ref: string) =>
      setChosen((prev) => {
        const base: Chosen = prev.planId === latestPlanId ? prev : { planId: latestPlanId, list: [], removed: [], removedExperiences: [] };
        const list = base.removedExperiences;
        return { ...base, removedExperiences: list.includes(ref) ? list.filter((r) => r !== ref) : [...list, ref] };
      }),
    [latestPlanId],
  );

  // The box empties the moment the message goes, not when the reply ends
  // (send resolves only once the whole reply has streamed). While a reply is
  // still coming, Enter does nothing and the text stays. What the guest
  // removed from the plan goes with the message, so the next plan leaves it out.
  const submit = useCallback(
    (text: string) => {
      if (!text.trim() || busy) return;
      setDraft("");
      setEnquiryOpen(false);
      stickToBottom.current = true;
      void send(text, { experiences: removedExperiences, transfers: removedTransfers }).then((started) => {
        if (!started) setDraft((current) => current || text);
      });
    },
    [busy, send, removedExperiences, removedTransfers],
  );
  const addExperiences = useCallback(() => submit("Please add more experiences to my plan."), [submit]);
  const openEnquiry = useCallback(() => setEnquiryOpen(true), []);

  // A prefill from the hero bar: sent once, as the guest's message.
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
        // Clear of the floating header.
        const clear = (headerRef.current?.offsetHeight ?? 64) + 8;
        const top = start.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - clear;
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
        className={`font-system fixed inset-0 z-[90] ease-[cubic-bezier(0.65,0,0.35,1)] ${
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
          className={`relative h-full transition-opacity ${
            full ? "opacity-100 duration-300 delay-300" : "opacity-0 duration-150"
          }`}
        >
        <div
          ref={scrollRef}
          onScroll={onScroll}
          role="log"
          aria-live="polite"
          aria-busy={busy}
          aria-label="Conversation with the HighTunis concierge"
          className="absolute inset-0 overflow-y-auto overscroll-contain"
        >
          <div
            className="mx-auto w-full max-w-[1120px] min-h-full px-4 md:px-8 pt-20 md:pt-24 flex flex-col"
            style={{ paddingBottom: dockHeight + 16 }}
          >
            {messages.length === 0 ? (
              <EmptyState />
            ) : (
              <div className="flex flex-col gap-8">
                {messages.map((m) =>
                  m.role === "guest" ? (
                    <div key={m.id} className={`${NARROW} flex justify-end`}>
                      <div className="max-w-[85%] rounded-[22px] rounded-br-[8px] bg-black text-white px-4 py-2.5 text-[16px] leading-[1.45] whitespace-pre-wrap">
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
                              removedExperiences={m.plan.experiences.filter((e) => removedExperiences.includes(e.ref))}
                              onCancel={() => setEnquiryOpen(false)}
                            />
                          ) : null
                        ) : null
                      }
                      onRequest={m.plan && m.id === latestPlanId ? openEnquiry : undefined}
                      addOns={addOns}
                      onToggleAddOn={toggleAddOn}
                      removedTransfers={removedTransfers}
                      onToggleTransfer={toggleTransfer}
                      removedExperiences={removedExperiences}
                      onToggleExperience={toggleExperience}
                      onAddExperiences={m.plan && m.id === latestPlanId ? addExperiences : undefined}
                      busy={busy}
                    />
                  ),
                )}
              </div>
            )}
          </div>
        </div>

        {/* The header floats over the conversation, which softens beneath it. */}
        <header
          ref={headerRef}
          className="absolute inset-x-0 top-0 z-10 h-16 md:h-20 px-4 md:px-8 flex items-center justify-between gap-4 pointer-events-none"
        >
          <div aria-hidden="true" className="scroll-edge-top absolute inset-x-0 top-0 -bottom-5" />
          <h2 id={titleId} className="relative text-[17px] font-semibold tracking-[-0.022em]">
            <Brand /> concierge
          </h2>
          {/* One glass capsule holds the header's controls, as Apple groups toolbar items. */}
          <div className="relative h-11 rounded-full pointer-events-auto">
            <GlassLayers lens={false} className="rounded-full" />
            <div className="relative h-full flex items-center">
              {messages.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      reset();
                      setEnquiryOpen(false);
                      setDraft("");
                      inputRef.current?.focus();
                    }}
                    className="h-11 rounded-full pl-[18px] pr-3.5 text-[15px] font-medium tracking-[-0.01em] hover:bg-black/[0.05] transition-colors focus-visible:!rounded-full"
                  >
                    New plan
                  </button>
                  <span aria-hidden="true" className="w-px h-5 bg-black/10" />
                </>
              )}
              <button
                type="button"
                // detail 0: activated with Enter or Space, not a pointer.
                onClick={(e) => minimise(e.detail === 0)}
                aria-label="Minimise the trip planner"
                title="Minimise. Your conversation stays."
                className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/[0.05] transition-colors focus-visible:!rounded-full"
              >
                <X size={19} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* The composer floats too: content scrolls on under the glass. */}
        <div ref={dockRef} className="absolute inset-x-0 bottom-0 z-10 px-3 md:px-8 pt-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-events-none">
          <div aria-hidden="true" className="scroll-edge-bottom absolute inset-x-0 bottom-0 top-8" />
          <div className={`${NARROW} relative`}>
            <div ref={composerRef} className="relative pointer-events-auto" style={{ borderRadius: COMPOSER_RADIUS }}>
              <GlassLens id={COMPOSER_LENS} target={composerRef} enabled={lens} radius={COMPOSER_RADIUS} />
              <GlassLayers lens={lens} lensFilter={COMPOSER_LENS_FILTER} className="rounded-[30px]" />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(draft);
                }}
                className="relative flex items-end gap-2 pl-5 pr-2 py-2"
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
                      submit(draft);
                    }
                  }}
                  placeholder={latestPlan ? "Ask for a change…" : prompt}
                  className="flex-1 min-w-0 self-center resize-none bg-transparent py-2.5 text-[17px] leading-[1.35] tracking-[-0.02em] max-h-40 [field-sizing:content] placeholder:text-black/45 focus-visible:!outline-none focus-visible:!shadow-none"
                />
                {busy ? (
                  <button
                    type="button"
                    onClick={stop}
                    aria-label="Stop"
                    className="shrink-0 w-11 h-11 rounded-full bg-black text-white flex items-center justify-center hover:bg-black/80 active:scale-95 transition focus-visible:!rounded-full"
                  >
                    <Square size={13} fill="currentColor" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    aria-label="Send"
                    className="shrink-0 w-11 h-11 rounded-full bg-black text-white flex items-center justify-center hover:bg-black/80 active:scale-95 transition disabled:bg-black/[0.12] disabled:text-white focus-visible:!rounded-full"
                  >
                    <ArrowUp size={20} strokeWidth={2.4} aria-hidden="true" />
                  </button>
                )}
              </form>
            </div>
            <p className="relative mt-2 text-center text-[11px] text-black/45 leading-snug">
              AI concierge. Prices are indicative until <Brand /> confirms them.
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

function EmptyState() {
  return (
    <div className="my-auto py-10 flex flex-col items-center text-center">
      <p className="text-[34px] md:text-[48px] font-semibold tracking-[-0.035em] leading-[1.05]">Where would you like to go?</p>
      <p className="mt-4 max-w-[32rem] text-[17px] text-black/55 leading-[1.5] tracking-[-0.01em]">
        Tell us when you are coming and what you would love to see and do. We come back with a day-by-day plan, our own villas and dars first, with
        indicative prices you can refine. Nothing is booked until you ask us to.
      </p>
    </div>
  );
}

/** While the concierge works: what it is doing right now, said with a shimmer. */
// What the guest reads while the concierge works: friendly, not the tool
// calls behind it. One every couple of seconds, in this order.
const THINKING = [
  "Reading your wishes…",
  "Sketching your route…",
  "Looking for stays you will love…",
  "Comparing hotels and prices…",
  "Finding the best-rated tours…",
  "Checking the drive between towns…",
  "Matching each day to your pace…",
  "Picking the places locals love…",
  "Checking dates and availability…",
  "Adding the finishing touches…",
];

/** A small plane circling a globe: the concierge is planning a trip. */
function TravelLoader() {
  return (
    <span aria-hidden="true" className="relative w-10 h-10 shrink-0 inline-flex items-center justify-center">
      <span className="absolute inset-[3px] rounded-full border-[1.5px] border-dashed border-[#1f4fd1]/30" />
      <Globe2 size={18} strokeWidth={1.75} className="text-[#1f4fd1]" />
      <span className="ai-orbit absolute inset-0">
        <Plane size={14} strokeWidth={2} className="absolute -top-[3px] left-1/2 -ml-[7px] rotate-45 text-[#1f4fd1] fill-[#1f4fd1]" />
      </span>
    </span>
  );
}

function Thinking({ writing }: { writing: boolean }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (writing) return;
    const id = setInterval(() => setTick((t) => t + 1), 2400);
    return () => clearInterval(id);
  }, [writing]);
  // Past the last phrase, keep cycling the middle ones rather than restart.
  const phrase = tick < THINKING.length ? THINKING[tick]! : THINKING[2 + ((tick - THINKING.length) % (THINKING.length - 3))]!;
  const status = writing ? "Writing your plan…" : phrase;
  return (
    <div className="flex items-center gap-3 mb-3">
      <TravelLoader />
      {/* Announced once, plainly; the moving line is for the eyes. */}
      <span className="sr-only">The concierge is working on your plan</span>
      <span key={status} aria-hidden="true" className="ai-shimmer ai-step-in text-[15px] font-medium">
        {status}
      </span>
    </div>
  );
}

/**
 * The reply as paragraphs, with lines that start with "- " shown as a list:
 * the model writes plain text, and sometimes a short list of stops.
 */
function ReplyText({ text, done }: { text: string; done: boolean }) {
  // Once the reply is complete, the name is kept untranslated. Not while it
  // streams: each paragraph then stays one text node that grows in place.
  const show = (s: string) => (done ? brandSafe(s) : s);
  const bullet = /^\s*[-•]\s+/;
  return (
    <div className="text-[17px] leading-[1.55] tracking-[-0.012em] text-black/90 flex flex-col gap-3">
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
                    <span>{show(line.replace(bullet, ""))}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p key={`${b}-${i}`} className="whitespace-pre-wrap">
                {show(g.lines.join("\n"))}
              </p>
            ),
          );
        })}
    </div>
  );
}

/**
 * An earlier plan, after the guest asked for a change: folded away under one
 * line, and opened read-only on request, so the versions can be compared.
 */
function EarlierPlan({ plan }: { plan: Plan }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={NARROW}>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[20px] bg-[#f5f5f7] px-5 py-3.5">
          <p className="text-[14px] leading-snug text-black/60">
            <span className="block font-semibold text-black/80">Earlier version of your plan</span>
            {shortDate(plan.checkin)} – {shortDate(plan.checkout)}
            {plan.totals.totalEur > 0 ? ` · ${eur(plan.totals.totalEur)}` : ""}
            {open ? "" : ". The latest is below."}
          </p>
          <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={secondary}>
            {open ? "Hide it" : "Show it"}
          </button>
        </div>
      </div>
      {open && <PlanView plan={plan} />}
    </>
  );
}

/**
 * One reply. Memoised: while the next reply streams in, earlier replies and
 * their plans keep their props and are not drawn again for every word.
 */
const ConciergeMessage = memo(function ConciergeMessage({
  message,
  onRetry,
  onRequest,
  requestSlot,
  addOns,
  onToggleAddOn,
  removedTransfers,
  onToggleTransfer,
  removedExperiences,
  onToggleExperience,
  onAddExperiences,
  busy,
}: {
  message: Extract<ChatMessage, { role: "concierge" }>;
  onRetry?: () => void;
  onRequest?: () => void;
  requestSlot: React.ReactNode;
  addOns: TransportAddOn[];
  onToggleAddOn: (addOn: TransportAddOn) => void;
  removedTransfers: string[];
  onToggleTransfer: (ref: string) => void;
  removedExperiences: string[];
  onToggleExperience: (ref: string) => void;
  onAddExperiences?: () => void;
  busy: boolean;
}) {
  const { text, plan, error, done } = message;

  return (
    <div className="flex flex-col">
      <div className={NARROW}>
        {done ? (
          <p className="mb-1.5 text-[13px] font-semibold text-black/45">Concierge</p>
        ) : (
          <Thinking writing={!!text} />
        )}

        {text && <ReplyText text={text} done={done} />}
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
            removedExperiences={removedExperiences}
            onToggleExperience={onToggleExperience}
            onAddExperiences={onAddExperiences}
            addDisabled={busy}
          />
          {requestSlot && <div className={NARROW}>{requestSlot}</div>}
        </>
      )}

      {plan && !onRequest && <EarlierPlan plan={plan} />}

      <div className={NARROW}>

        {error && (
          <div role="alert" className="mt-3 rounded-[20px] bg-[#f5f5f7] px-5 py-4">
            <p className="text-[15px]">{error.message}</p>
            {error.retryable && onRetry && (
              <button type="button" onClick={onRetry} className={`${secondary} mt-3`}>
                Try again
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
