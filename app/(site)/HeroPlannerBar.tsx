"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  motion,
  transform,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { usePlanner } from "@/app/components/planner/PlannerProvider";
import { PLANNER_PROMPTS } from "@/app/components/planner/examples";
import { useTypewriter } from "@/app/components/planner/useTypewriter";
import { wordmarkFont } from "@/app/fonts";
import GlassLens, { useLensSupport } from "@/app/components/GlassLens";

/*
 * The hero is two layers with the same layout: the HIGHTUNIS wordmark, and
 * under it the AI planner's bar, as one group a little above the centre.
 * HomeHero's screen-blended layer draws the wordmark, which turns from white
 * to a window onto the photo as the page turns white; this layer draws the
 * bar in the same place. Both lay out with HERO_STACK and WORDMARK, so the
 * bar sits right under the letters at every width.
 */
export const HERO_STACK = "absolute inset-0 px-4 md:px-6 flex flex-col items-center justify-center pb-[20vh] md:pb-[22vh]";
export const WORDMARK = `${wordmarkFont.className} text-[13.5vw] md:text-[12vw] leading-[0.8] uppercase whitespace-nowrap tracking-[-0.05em]`;
// The gap holds the line that says what the bar is, just above it.
export const BAR_BOX = "mt-[4.5rem] md:mt-[max(6rem,7vw)] w-[min(760px,calc(100vw-2rem))] h-[60px] md:h-[68px]";

/*
 * Driven by the hero's scrollYProgress, no timer. The page turns white
 * between 0.01 and 0.25; over the same stretch the glass bar fills with
 * dark glass, in step with the wordmark.
 *
 * Function-form transforms on purpose: framer-motion 12 hands a range-mapped
 * value derived from useScroll to a native ScrollTimeline, which with this
 * hero's target and offsets does not track the same progress. A function is
 * never accelerated, so it follows exactly the progress the hero uses.
 */
export const TURN_START = 0.01;
export const TURN_END = 0.25;
// The dimming layer under the glass's highlights. Apple puts about 35%
// black under clear glass over bright media; this starts lighter on the
// photo and deepens as the page turns white, until the bar is dark glass
// over the photo that HomeHero keeps showing behind it.
const toDim = transform([TURN_START, TURN_END], [0.18, 0.62]);
const LENS_ID = "hero-glass-lens";
// Less blur than the plain pane: with the lens, the bending is what reads as glass.
const LENS_FILTER = `url(#${LENS_ID}) blur(7px) saturate(185%) brightness(1.05)`;
const toInk = transform([TURN_START, TURN_END], ["rgba(255, 255, 255, 1)", "rgba(0, 0, 0, 1)"]);
// A soft shade keeps the white line readable on the photo, gone by the time it is black.
const toInkShadow = transform([TURN_START, 0.15], ["0 1px 14px rgba(0, 0, 0, 0.55)", "0 1px 14px rgba(0, 0, 0, 0)"]);

export default function HeroPlannerBar({ progress }: { progress: MotionValue<number> }) {
  const { open } = usePlanner();
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const lens = useLensSupport();
  const [text, setText] = useState("");
  // The hero is still in view, so the placeholder may type.
  const [onScreen, setOnScreen] = useState(true);

  const prompt = useTypewriter(PLANNER_PROMPTS, onScreen && !text);

  const dim = useTransform(progress, toDim);
  const ink = useTransform(progress, toInk);
  const inkShadow = useTransform(progress, toInkShadow);

  const sync = (p: number) => setOnScreen(p < 1);
  useMotionValueEvent(progress, "change", sync);
  // The page can load already scrolled into the hero (reload, Back), in which
  // case no change event arrives until the next scroll.
  useEffect(() => {
    const frame = requestAnimationFrame(() => sync(progress.get()));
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
    <div className={`${HERO_STACK} z-20 pointer-events-none`}>
      {/* Takes the wordmark's room, so the bar lands where HomeHero leaves space for it. */}
      <div aria-hidden="true" className={`${WORDMARK} invisible`}>
        HIGHTUNIS
      </div>

      <div ref={barRef} className={`${BAR_BOX} relative`}>
        {/* Says what the bar is before anyone types: white on the photo, black on the white page. */}
        <motion.p
          style={{ color: ink, textShadow: inkShadow }}
          className="absolute inset-x-0 bottom-full mb-3 md:mb-4 text-center text-[15px] md:text-[17px] font-normal"
        >
          Plan your trip with our AI concierge
        </motion.p>

        {/* The glass, back to front: pane, dimming, edge (no lens), rim. Siblings, not nested. */}
        <GlassLens id={LENS_ID} target={barRef} enabled={lens} />
        <div
          aria-hidden="true"
          className="lg-pane absolute inset-0 rounded-full"
          style={lens ? { backdropFilter: LENS_FILTER, WebkitBackdropFilter: LENS_FILTER } : undefined}
        />
        <motion.div aria-hidden="true" style={{ opacity: dim }} className="absolute inset-0 rounded-full bg-black" />
        {!lens && <div aria-hidden="true" className="lg-edge absolute inset-0 rounded-full" />}
        <div aria-hidden="true" className="lg-rim absolute inset-0 rounded-full" />

        <motion.form
          ref={formRef}
          role="search"
          aria-label="Plan your trip with the AI concierge"
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
          className="font-system absolute inset-0 rounded-full pointer-events-auto flex items-center gap-3 md:gap-4 pl-6 pr-1.5 md:pl-7 md:pr-2"
        >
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
            className="flex-1 min-w-0 bg-transparent text-white caret-white placeholder:text-white/80 text-[17px] md:text-[19px] font-normal tracking-[-0.022em] focus-visible:!outline-none focus-visible:!shadow-none"
          />
          {/* The one primary action: a filled capsule on the glass, not more glass. */}
          <button
            type="submit"
            aria-label="Plan my trip"
            className="group lg-cta shrink-0 h-12 w-12 md:w-auto md:h-[52px] md:px-6 rounded-full flex items-center justify-center text-[15px] font-semibold tracking-[-0.01em] active:scale-[0.97] focus-visible:!rounded-full"
          >
            <span className="hidden md:inline">Plan my trip</span>
            <span aria-hidden="true" className="reveal-arrow">
              <ArrowRight className="w-[18px] h-[18px] shrink-0" strokeWidth={2.25} />
            </span>
          </button>
        </motion.form>

      </div>
    </div>
  );
}
