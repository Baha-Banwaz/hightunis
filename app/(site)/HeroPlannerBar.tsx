"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import {
  motion,
  transform,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { usePlanner } from "@/app/components/planner/PlannerProvider";
import { PLANNER_EXAMPLES, PLANNER_PROMPTS } from "@/app/components/planner/examples";
import { useTypewriter } from "@/app/components/planner/useTypewriter";
import AiOrb from "@/app/components/planner/AiOrb";

/**
 * The AI planner's bar: a liquid-glass pill that takes the place of the
 * HIGHTUNIS wordmark once the hero has turned white.
 *
 * Shape and position are shared with the black pill in HomeHero's blend
 * layer, which becomes a window onto the hero photo; this bar sits exactly
 * over that window and blurs the photo behind it. Keep both on
 * HERO_BAR_SHAPE, and keep this bar free of transforms, or the glass and the
 * window drift apart.
 */
export const HERO_BAR_SHAPE =
  "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(820px,calc(100vw-2rem))] h-16 md:h-[84px] rounded-full";

/*
 * Driven by the hero's own scrollYProgress, no timer. The photo fades to
 * white between 0.01 and 0.25 and the wordmark dissolves by 0.18, so the
 * glass comes in over 0.14 -> 0.25, while the window under it opens, and the
 * words around it just after, once the page behind them is nearly white.
 *
 * Function-form transforms on purpose. framer-motion 12 hands a range-mapped
 * opacity derived from useScroll to a native ScrollTimeline, and with this
 * hero's target and offsets that timeline does not track the same progress:
 * the bar slid in but stayed at opacity 0. A function is never accelerated,
 * so the value follows exactly the scroll progress the hero uses.
 */
export const BAR_IN_START = 0.14;
export const BAR_IN_END = 0.25;
const toBarOpacity = transform([BAR_IN_START, BAR_IN_END], [0, 1]);
const toWordsOpacity = transform([0.18, 0.27], [0, 1]);
const toWordsY = transform([0.18, 0.27], [14, 0]);

export default function HeroPlannerBar({ progress }: { progress: MotionValue<number> }) {
  const reduceMotion = useReducedMotion();
  const { open } = usePlanner();
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  // While the bar cannot be seen it must not be reachable either: inert takes
  // it out of the tab order and the accessibility tree.
  const [active, setActive] = useState(false);

  // Example trips type themselves into the empty bar while it is showing.
  const prompt = useTypewriter(PLANNER_PROMPTS, active && !text);

  const barOpacity = useTransform(progress, toBarOpacity);
  const wordsOpacity = useTransform(progress, toWordsOpacity);
  const wordsY = useTransform(progress, toWordsY);
  // Reduced motion: no fade or slide, it is simply there once the hero is white.
  const stepped = useTransform(progress, (p) => (p >= BAR_IN_START ? 1 : 0));

  useMotionValueEvent(progress, "change", (p) => setActive(p >= BAR_IN_START));
  // The page can load already scrolled into the hero (reload, Back), in which
  // case no change event arrives until the next scroll.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setActive(progress.get() >= BAR_IN_START));
    return () => cancelAnimationFrame(frame);
  }, [progress]);

  const submit = (value: string) => {
    // The chat grows out of the bar itself.
    const rect = formRef.current?.getBoundingClientRect();
    const origin = rect
      ? {
          top: rect.top,
          right: window.innerWidth - rect.right,
          bottom: window.innerHeight - rect.bottom,
          left: rect.left,
          radius: rect.height / 2,
        }
      : undefined;
    open(value.trim() || undefined, origin);
    // Sent: the bar is ready for the next trip.
    setText("");
  };

  return (
    <div inert={!active} aria-hidden={!active} className="absolute inset-0 z-20 pointer-events-none">
      <motion.div
        style={{ opacity: reduceMotion ? stepped : wordsOpacity, y: reduceMotion ? 0 : wordsY }}
        className="absolute inset-x-0 bottom-[calc(50%+32px+22px)] md:bottom-[calc(50%+42px+32px)] px-6 text-center"
      >
        <p className="text-[10px] md:text-[11px] font-bold uppercase tracking-[3px] text-black/55">✦ AI concierge</p>
        <h2 className="mt-3 text-[26px] md:text-[44px] font-medium tracking-[-0.03em] leading-[1.05] text-black">
          Let our AI plan your trip.
        </h2>
        <p className="mt-3 mx-auto max-w-[34rem] text-[14px] md:text-[16px] leading-relaxed text-black/60">
          Tell it your dates and what you love. It builds a day-by-day plan with stays, experiences and prices.
        </p>
      </motion.div>

      <motion.form
        ref={formRef}
        role="search"
        aria-label="Plan your trip with the AI concierge"
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        style={{ opacity: reduceMotion ? stepped : barOpacity }}
        className={`${HERO_BAR_SHAPE} liquid-glass pointer-events-auto flex items-center gap-3 md:gap-5 pl-3 pr-2 md:pl-5 md:pr-3 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-black has-[input:focus-visible]:outline-offset-4`}
      >
        <AiOrb className="w-10 h-10 md:w-[52px] md:h-[52px]" />
        <label htmlFor={inputId} className="sr-only">
          Your dates and what you would love to see and do
        </label>
        <input
          id={inputId}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          autoComplete="off"
          enterKeyHint="go"
          placeholder={prompt}
          className="flex-1 min-w-0 bg-transparent text-white caret-white placeholder:text-white/75 text-[16px] md:text-[26px] font-medium tracking-[-0.02em] focus-visible:!outline-none focus-visible:!shadow-none [text-shadow:0_1px_12px_rgba(0,0,0,0.25)]"
        />
        <button
          type="submit"
          aria-label="Plan my trip"
          className="shrink-0 w-11 h-11 md:w-[60px] md:h-[60px] rounded-full bg-white text-black flex items-center justify-center shadow-[0_6px_20px_-6px_rgba(0,0,0,0.5)] hover:scale-105 active:scale-95 transition-transform focus-visible:!rounded-full"
        >
          <ArrowUp className="w-5 h-5 md:w-6 md:h-6" strokeWidth={2.25} aria-hidden="true" />
        </button>
      </motion.form>

      {/* One row: on phones it scrolls sideways rather than wrapping, so it
          stays short enough to clear the statement rising below it. */}
      <motion.ul
        aria-label="Examples"
        style={{ opacity: reduceMotion ? stepped : wordsOpacity }}
        className="absolute inset-x-0 top-[calc(50%+32px+16px)] md:top-[calc(50%+42px+24px)] mx-auto w-full max-w-[min(820px,100vw)] px-4 flex flex-nowrap md:flex-wrap md:justify-center gap-2 overflow-x-auto pointer-events-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {PLANNER_EXAMPLES.map((example) => (
          <li key={example} className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setText(example);
                submit(example);
              }}
              className="rounded-full border border-black/12 bg-white px-4 py-2 whitespace-nowrap text-[13px] font-medium text-black/75 hover:bg-black hover:text-white hover:border-black transition-colors focus-visible:!rounded-full"
            >
              {example}
            </button>
          </li>
        ))}
      </motion.ul>
    </div>
  );
}
