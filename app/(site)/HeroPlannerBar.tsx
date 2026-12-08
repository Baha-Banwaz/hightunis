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
import { wordmarkFont } from "@/app/fonts";

/*
 * The hero is two layers with the same layout: the HIGHTUNIS wordmark, and
 * under it the AI planner's bar, as one group a little above the centre.
 * HomeHero's screen-blended layer draws the wordmark, which turns from white
 * to a window onto the photo as the page turns white; this layer draws the
 * bar in the same place. Both lay out with HERO_STACK and WORDMARK, so the
 * bar sits right under the letters at every width.
 */
export const HERO_STACK = "absolute inset-0 px-4 md:px-6 flex flex-col items-center justify-center pb-[12vh] md:pb-[14vh]";
export const WORDMARK = `${wordmarkFont.className} text-[13.5vw] md:text-[12vw] leading-[0.8] uppercase whitespace-nowrap tracking-[-0.05em]`;
export const BAR_BOX = "mt-7 md:mt-[2.6vw] w-[min(820px,calc(100vw-2rem))] h-16 md:h-[84px]";

/*
 * Driven by the hero's scrollYProgress, no timer. The page turns white
 * between 0.01 and 0.25; over the same stretch the glass bar fills with
 * black, in step with the wordmark. The example chips come in once the page
 * behind them is nearly white.
 *
 * Function-form transforms on purpose: framer-motion 12 hands a range-mapped
 * value derived from useScroll to a native ScrollTimeline, which with this
 * hero's target and offsets does not track the same progress. A function is
 * never accelerated, so it follows exactly the progress the hero uses.
 */
export const TURN_START = 0.01;
export const TURN_END = 0.25;
const CHIPS_IN = 0.18;
const toBlack = transform([TURN_START, TURN_END], [0, 1]);
const toChipsOpacity = transform([CHIPS_IN, 0.27], [0, 1]);
const toChipsY = transform([CHIPS_IN, 0.27], [10, 0]);

export default function HeroPlannerBar({ progress }: { progress: MotionValue<number> }) {
  const reduceMotion = useReducedMotion();
  const { open } = usePlanner();
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  // light: the page behind is white enough for the chips and a black focus
  // ring. onScreen: the hero is still in view, so the placeholder may type.
  const [light, setLight] = useState(false);
  const [onScreen, setOnScreen] = useState(true);

  const prompt = useTypewriter(PLANNER_PROMPTS, onScreen && !text);

  const black = useTransform(progress, toBlack);
  const chipsOpacity = useTransform(progress, toChipsOpacity);
  const chipsY = useTransform(progress, toChipsY);
  // Reduced motion: the chips do not fade or slide, they are there once the page is white.
  const stepped = useTransform(progress, (p) => (p >= CHIPS_IN ? 1 : 0));

  const sync = (p: number) => {
    setLight(p >= CHIPS_IN);
    setOnScreen(p < 1);
  };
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
        <motion.form
          ref={formRef}
          role="search"
          aria-label="Plan your trip with the AI concierge"
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
          className={`liquid-glass absolute inset-0 rounded-full overflow-hidden pointer-events-auto flex items-center gap-3 md:gap-5 pl-3 pr-2 md:pl-5 md:pr-3 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-4 ${
            light ? "has-[input:focus-visible]:outline-black" : "has-[input:focus-visible]:outline-white"
          }`}
        >
          {/* Glass on the photo, black on the white page: it fills in as the page turns. */}
          <motion.span aria-hidden="true" style={{ opacity: black }} className="absolute inset-0 rounded-full bg-black" />
          <AiOrb className="relative w-10 h-10 md:w-[52px] md:h-[52px]" />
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
            className="relative flex-1 min-w-0 bg-transparent text-white caret-white placeholder:text-white/75 text-[16px] md:text-[26px] font-medium tracking-[-0.02em] focus-visible:!outline-none focus-visible:!shadow-none [text-shadow:0_1px_12px_rgba(0,0,0,0.25)]"
          />
          <button
            type="submit"
            aria-label="Plan my trip"
            className="relative shrink-0 w-11 h-11 md:w-[60px] md:h-[60px] rounded-full bg-white text-black flex items-center justify-center shadow-[0_6px_20px_-6px_rgba(0,0,0,0.5)] hover:scale-105 active:scale-95 transition-transform focus-visible:!rounded-full"
          >
            <ArrowUp className="w-5 h-5 md:w-6 md:h-6" strokeWidth={2.25} aria-hidden="true" />
          </button>
        </motion.form>

        {/* One row: on phones it scrolls sideways rather than wrapping. Out
            of reach while it cannot be seen. */}
        <motion.ul
          aria-label="Examples"
          inert={!light}
          aria-hidden={!light}
          style={{ opacity: reduceMotion ? stepped : chipsOpacity, y: reduceMotion ? 0 : chipsY }}
          className="absolute left-1/2 -translate-x-1/2 top-full mt-4 md:mt-6 w-screen max-w-[min(820px,100vw)] px-4 flex flex-nowrap md:flex-wrap md:justify-center gap-2 overflow-x-auto pointer-events-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
    </div>
  );
}
