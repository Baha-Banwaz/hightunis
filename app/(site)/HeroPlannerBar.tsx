"use client";

import { useEffect, useId, useState } from "react";
import {
  motion,
  transform,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { usePlanner } from "@/app/components/planner/PlannerProvider";

/**
 * The trip planner's search bar, revealed inside the pinned hero.
 *
 * Driven by the hero's own scrollYProgress, no timer. The hero is 180vh, so
 * its frame is pinned for the first 80vh of scroll, which is 0 -> 80/180 of
 * scrollYProgress. The bar comes in between 55% and 75% of that pinned
 * stretch: 0.55 x 80/180 = 0.244 and 0.75 x 80/180 = 0.333. The photo has
 * finished fading to white at 0.25, so the bar never sits on the full-screen
 * photo.
 */
const PINNED_FRACTION = 80 / 180;
export const BAR_IN_START = 0.55 * PINNED_FRACTION;
export const BAR_IN_END = 0.75 * PINNED_FRACTION;

// Function-form transforms on purpose. framer-motion 12 hands a range-mapped
// opacity derived from useScroll to a native ScrollTimeline, and with this
// hero's target and offsets that timeline does not track the same progress:
// the bar slid in but stayed at opacity 0. A function is never accelerated,
// so the value follows exactly the scroll progress the hero uses.
const toOpacity = transform([BAR_IN_START, BAR_IN_END], [0, 1]);
const toY = transform([BAR_IN_START, BAR_IN_END], [20, 0]);

export const PLANNER_EXAMPLES = [
  "4 nights in Djerba, beach + desert",
  "A week: Tunis, Hammamet, Sahara",
  "Romantic weekend in Sidi Bou Said",
];

export default function HeroPlannerBar({ progress }: { progress: MotionValue<number> }) {
  const reduceMotion = useReducedMotion();
  const { open } = usePlanner();
  const inputId = useId();
  const [text, setText] = useState("");
  // While the bar cannot be seen it must not be reachable either: inert takes
  // it out of the tab order and the accessibility tree.
  const [active, setActive] = useState(false);

  const fadedOpacity = useTransform(progress, toOpacity);
  const fadedY = useTransform(progress, toY);
  // Reduced motion: no fade or slide, it is simply there once the hero is white.
  const steppedOpacity = useTransform(progress, (p) => (p >= BAR_IN_START ? 1 : 0));

  useMotionValueEvent(progress, "change", (p) => setActive(p >= BAR_IN_START));
  // The page can load already scrolled into the hero (reload, Back), in which
  // case no change event arrives until the next scroll.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setActive(progress.get() >= BAR_IN_START));
    return () => cancelAnimationFrame(frame);
  }, [progress]);

  const submit = (value: string) => {
    const trimmed = value.trim();
    open(trimmed || undefined);
  };

  return (
    <motion.div
      style={{
        opacity: reduceMotion ? steppedOpacity : fadedOpacity,
        y: reduceMotion ? 0 : fadedY,
      }}
      inert={!active}
      aria-hidden={!active}
      // Below the letters: the wordmark is 12vw (13.5vw on phones) at
      // leading 0.8, so its lower edge sits about 5-6vw under the centre.
      className="absolute inset-x-0 top-[calc(50%+6.5vw+1rem)] md:top-[calc(50%+6vw+2.5rem)] z-20 px-4 flex flex-col items-center"
    >
      <form
        role="search"
        aria-label="Plan your trip"
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        className="w-full max-w-[640px] flex flex-col sm:flex-row border-2 border-black bg-white"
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
          placeholder="Tell us your dates and what you'd love to do…"
          className="flex-1 min-w-0 bg-white px-4 sm:px-5 py-3 sm:py-3.5 text-[13px] sm:text-sm text-black placeholder:text-black/45 focus-visible:outline-offset-[-3px]"
        />
        <button
          type="submit"
          className="shrink-0 bg-black text-white px-6 py-3 sm:py-3.5 border-t-2 sm:border-t-0 sm:border-l-2 border-black text-[11px] font-bold uppercase tracking-[3px] hover:bg-black/80 transition-colors focus-visible:outline-offset-[-3px]"
        >
          Plan my trip →
        </button>
      </form>

      {/* One row: on phones it scrolls sideways rather than wrapping, so the
          bar stays short enough to clear the statement rising below it. */}
      <ul
        aria-label="Examples"
        className="mt-3 md:mt-4 w-full max-w-[640px] md:max-w-[960px] flex flex-nowrap md:flex-wrap md:justify-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {PLANNER_EXAMPLES.map((example) => (
          <li key={example} className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setText(example);
                submit(example);
              }}
              className="border border-black bg-white px-3 py-2 whitespace-nowrap text-[10px] font-bold uppercase tracking-[2px] text-black hover:bg-black hover:text-white transition-colors"
            >
              {example}
            </button>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}
