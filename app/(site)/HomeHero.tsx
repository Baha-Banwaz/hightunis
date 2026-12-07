"use client";

import { useRef } from "react";
import Image from "next/image";
import { motion, useScroll, useTransform } from "framer-motion";
import Statement from "./Statement";
import PartnerLogos from "@/app/components/PartnerLogos";
import { wordmarkFont } from "@/app/fonts";
import HeroPlannerBar from "./HeroPlannerBar";

export default function HomeHero() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  const bgWhiteValue = useTransform(scrollYProgress, [0.01, 0.25], ["rgba(255, 255, 255, 0)", "rgba(255, 255, 255, 1)"]);
  const textBlackValue = useTransform(scrollYProgress, [0.01, 0.25], ["rgba(255, 255, 255, 1)", "rgba(0, 0, 0, 1)"]);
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
              src="/hero.jpg"
              alt="Whitewashed houses with blue doors above the Gulf of Tunis at dusk, seen from Sidi Bou Said"
              fill
              sizes="100vw"
              className="object-cover opacity-90"
              priority
            />
          </motion.div>

          {/* Layer 2: The Native Blend Mask Element */}
          <motion.div
            style={{ backgroundColor: bgWhiteValue }}
            className="absolute inset-0 z-10 w-full px-4 md:px-6 flex flex-col items-center justify-center text-center mix-blend-screen pointer-events-none"
          >
            <motion.h1
              className={`${wordmarkFont.className} text-[13.5vw] md:text-[12vw] leading-[0.8] uppercase whitespace-nowrap`}
              style={{ color: textBlackValue, letterSpacing: "-0.05em" }}
            >
              HIGHTUNIS
            </motion.h1>

            <motion.div
              style={{ opacity: subTextOpacity }}
              className="flex w-full justify-between items-end mt-8 md:mt-16 px-4 md:px-12"
            >
              <p className="text-white text-xs md:text-sm font-bold tracking-widest uppercase max-w-xs text-left">
                The absolute pinnacle of luxury living & experiences.
              </p>
              <div className="hidden md:block text-white text-xs font-bold tracking-widest uppercase mb-2">
                Scroll to discover
              </div>
            </motion.div>
          </motion.div>

          {/* Layer 3: the trip planner bar. Its own layer, outside the
              screen-blended one above, which would blend black to white. */}
          <HeroPlannerBar progress={scrollYProgress} />

        </div>
      </div>

      {/* 2. STATEMENT
          The hero is 180vh, so its frame stays pinned for 80vh of scroll.
          The photo finishes fading to white at 0.25 x 180vh = 45vh, the
          white HIGHTUNIS then holds on its own, and only after that does the
          statement start to rise: pulled up 24vh over the empty lower part
          of the pinned frame, it enters at 180 - 24 - 100 = 56vh. That keeps
          the gap below HIGHTUNIS small without cutting the hero effect short.
          Transparent and above the hero's sticky frame. */}
      <div className="relative z-20 -mt-[24vh]">
        <Statement />
      </div>
      <PartnerLogos />
    </>
  );
}
