"use client";

import { useRef } from "react";
import Image from "next/image";
import { motion, transform, useScroll, useTransform } from "framer-motion";
import PartnerLogos from "@/app/components/PartnerLogos";
import HeroPlannerBar, { TURN_END, TURN_START } from "./HeroPlannerBar";
import { BAR_BOX, HERO_IMAGE, HERO_STACK, WORDMARK } from "@/app/components/heroLayout";

// Function form, for the reason given in HeroPlannerBar: a range-mapped
// value from useScroll can be handed to a native ScrollTimeline that does
// not follow this hero's progress.
const toWordmarkColor = transform([TURN_START, TURN_END], ["rgba(255, 255, 255, 1)", "rgba(0, 0, 0, 1)"]);
// The white veil's opacity. Function form above all here: framer-motion
// would hand a range-mapped opacity to that native ScrollTimeline, and the
// veil came in late and faint.
const toVeilOpacity = transform([TURN_START, TURN_END], [0, 1]);

export default function HomeHero() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  // The white veil fades in by opacity, which the compositor applies without
  // a repaint; animating a background colour repainted the whole screen on
  // every scroll frame through the hero.
  const veilOpacity = useTransform(scrollYProgress, toVeilOpacity);
  const wordmarkColor = useTransform(scrollYProgress, toWordmarkColor);
  const subTextOpacity = useTransform(scrollYProgress, [0, 0.1], [1, 0]);
  const scaleImage = useTransform(scrollYProgress, [0, 1], [1, 1.15]);

  return (
    <>
      {/* SECTION 1: HERO */}
      <div ref={containerRef} className="relative h-[180vh]">
        <div className="sticky top-0 h-screen w-full overflow-hidden flex items-center justify-center bg-black">

          {/* Layer 1: Image */}
          <motion.div
            style={{ scale: scaleImage }}
            className="absolute inset-0 w-full h-full"
          >
            <Image
              src={HERO_IMAGE.src}
              alt="Whitewashed houses with blue doors above the Gulf of Tunis at dusk, seen from Sidi Bou Said"
              fill
              sizes={HERO_IMAGE.sizes}
              // A tiny blurred copy, inlined, until the photo is in.
              placeholder="blur"
              className="hero-photo object-cover opacity-90"
              priority
            />
          </motion.div>

          {/* Layer 2: the blend mask. Screen-blended over the photo, so its
              white veil whitens the page as you scroll, and anything black in
              it is a window onto the photo. HIGHTUNIS starts white on the
              photo and turns black, so as the page whitens the letters are
              left as cut-outs with the photo showing through. Under the
              bar there is a window too; the bar itself is layer 3. */}
          <div className="absolute inset-0 z-10 w-full mix-blend-screen pointer-events-none">
            {/* The veil, under the letters (HERO_STACK is positioned and
                comes after it). */}
            <motion.div aria-hidden="true" style={{ opacity: veilOpacity }} className="absolute inset-0 bg-white will-change-[opacity]" />
            <div className={HERO_STACK}>
              <motion.h1 translate="no" className={WORDMARK} style={{ color: wordmarkColor }}>
                {/* Read as one word; the letters are separate only so they
                    can come in one after another on the first visit. */}
                <span className="sr-only">HIGHTUNIS</span>
                <span aria-hidden="true">
                  {"HIGHTUNIS".split("").map((letter, i) => (
                    <span key={i} className="hero-letter inline-block" style={{ "--i": i } as React.CSSProperties}>
                      {letter}
                    </span>
                  ))}
                </span>
              </motion.h1>
              {/* A window onto the photo under the glass bar, like the
                  letters: so the glass always has light to bend, and on
                  the white page it is dark glass over the sea, not a
                  grey slab over white. */}
              <div aria-hidden="true" className={`${BAR_BOX} rounded-full bg-black`} />
            </div>

            <motion.div
              style={{ opacity: subTextOpacity }}
              className="absolute inset-x-0 bottom-8 md:bottom-12 flex w-full justify-between items-end px-8 md:px-[4.5rem]"
            >
              <p className="hero-fade [--d:1.3s] text-white text-xs md:text-sm font-bold tracking-widest uppercase max-w-xs text-left">
                The absolute pinnacle of luxury living & experiences.
              </p>
              <div className="hero-fade [--d:1.3s] hidden md:block text-white text-xs font-bold tracking-widest uppercase">
                Scroll to discover
              </div>
            </motion.div>
          </div>

          {/* Layer 3: the AI planner's bar, in the room left under the
              wordmark. Its own layer: inside the screen-blended one it would
              be blended too, and its black would turn into a window. */}
          <HeroPlannerBar progress={scrollYProgress} />

        </div>
      </div>

      {/* The hero is 180vh, so its frame stays pinned for 80vh of scroll.
          The photo finishes fading to white at 0.25 x 180vh = 45vh, and the
          AI planner bar then holds on a clean white screen for the rest of
          the pinned stretch before the partner logos come up. */}
      <PartnerLogos />
    </>
  );
}
