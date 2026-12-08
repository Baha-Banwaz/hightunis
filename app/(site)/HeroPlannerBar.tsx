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
 * black, in step with the wordmark, and its button turns from black to white.
 *
 * Function-form transforms on purpose: framer-motion 12 hands a range-mapped
 * value derived from useScroll to a native ScrollTimeline, which with this
 * hero's target and offsets does not track the same progress. A function is
 * never accelerated, so it follows exactly the progress the hero uses.
 */
export const TURN_START = 0.01;
export const TURN_END = 0.25;
const toBlack = transform([TURN_START, TURN_END], [0, 1]);
const toInk = transform([TURN_START, TURN_END], ["rgba(255, 255, 255, 1)", "rgba(0, 0, 0, 1)"]);
// A soft shade keeps the white line readable on the photo, gone by the time it is black.
const toInkShadow = transform([TURN_START, 0.15], ["0 1px 14px rgba(0, 0, 0, 0.55)", "0 1px 14px rgba(0, 0, 0, 0)"]);
// The button is the bar's opposite: black on the glass, white on the black
// bar. It swaps over a short stretch in the middle, so it is never grey for long.
const toButtonBg = transform([0.1, 0.16], ["rgba(0, 0, 0, 1)", "rgba(255, 255, 255, 1)"]);
const toButtonInk = transform([0.1, 0.16], ["rgba(255, 255, 255, 1)", "rgba(0, 0, 0, 1)"]);

export default function HeroPlannerBar({ progress }: { progress: MotionValue<number> }) {
  const { open } = usePlanner();
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  // The hero is still in view, so the placeholder may type.
  const [onScreen, setOnScreen] = useState(true);

  const prompt = useTypewriter(PLANNER_PROMPTS, onScreen && !text);

  const black = useTransform(progress, toBlack);
  const ink = useTransform(progress, toInk);
  const inkShadow = useTransform(progress, toInkShadow);
  const buttonBg = useTransform(progress, toButtonBg);
  const buttonInk = useTransform(progress, toButtonInk);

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

      <div className={`${BAR_BOX} relative`}>
        {/* Says what the bar is before anyone types: white on the photo, black on the white page. */}
        <motion.p
          style={{ color: ink, textShadow: inkShadow }}
          className="absolute inset-x-0 bottom-full mb-3 md:mb-4 text-center text-[15px] md:text-[17px] font-normal"
        >
          Plan your trip with our AI concierge
        </motion.p>

        <motion.form
          ref={formRef}
          role="search"
          aria-label="Plan your trip with the AI concierge"
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
          className="liquid-glass absolute inset-0 rounded-full overflow-hidden pointer-events-auto flex items-center gap-3 md:gap-4 pl-6 pr-1.5 md:pl-7 md:pr-2"
        >
          {/* Glass on the photo, black on the white page: it fills in as the page turns. */}
          <motion.span aria-hidden="true" style={{ opacity: black }} className="absolute inset-0 rounded-full bg-black" />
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
            className="relative flex-1 min-w-0 bg-transparent text-white caret-white placeholder:text-white/70 text-[16px] md:text-[19px] font-medium tracking-[-0.01em] focus-visible:!outline-none focus-visible:!shadow-none"
          />
          <motion.button
            type="submit"
            aria-label="Plan my trip"
            style={{ backgroundColor: buttonBg, color: buttonInk }}
            className="relative shrink-0 h-12 w-12 md:w-auto md:h-[52px] md:px-6 rounded-full flex items-center justify-center gap-2 text-[14px] font-semibold shadow-[0_6px_18px_-8px_rgba(0,0,0,0.6)] hover:brightness-125 active:scale-[0.97] transition-[filter,transform] focus-visible:!rounded-full"
          >
            <span className="hidden md:inline">Plan my trip</span>
            <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.25} aria-hidden="true" />
          </motion.button>
        </motion.form>

      </div>
    </div>
  );
}
