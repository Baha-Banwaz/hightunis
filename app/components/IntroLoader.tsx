"use client";

import { useEffect, useRef, useState } from "react";
import { getImageProps } from "next/image";
import { animate, motion, useMotionValue, useTransform, type MotionStyle } from "framer-motion";
import { BAR_BOX, HERO_IMAGE, HERO_STACK, WORDMARK } from "@/app/components/heroLayout";

/*
 * The first-visit intro: HIGHTUNIS on a white page, with the hero photo
 * showing through the letters, the cut-out the hero itself turns into as
 * you scroll. While the photo and the wordmark's font load, the photo fills
 * the letters from the bottom up (in CSS, so from the very first paint). Then, on the homepage, the hero's scroll
 * effect plays in reverse: the white lifts and the letters turn white over
 * the full photo, which is exactly the hero's first frame, so the intro
 * hands over to the page without a cut. On other pages it fades away once
 * the letters are full.
 *
 * Built like the hero: the photo, and over it a screen-blended white layer
 * whose black letters are windows onto the photo. The photo is requested
 * exactly as HomeHero's <Image> requests it, so it is one download.
 *
 * Whether it plays is decided before paint by INTRO_SCRIPT. It never holds
 * the page for long: at least MIN_MS so it does not flicker, at most MAX_MS
 * whatever is still loading, and a scroll, tap or key skips to the end. If
 * the JavaScript never runs, a CSS animation (globals.css) removes it.
 */
const MIN_MS = 1100;
const MAX_MS = 3200;
const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));

/** An animation as a promise, which a stop (skip, unmount) settles too. */
function run(start: (onComplete: () => void) => { stop: () => void }, stops: (() => void)[]) {
  return new Promise<void>((resolve) => {
    const controls = start(resolve);
    stops.push(() => {
      controls.stop();
      resolve();
    });
  });
}

export default function IntroLoader() {
  const [phase, setPhase] = useState<"fill" | "reveal" | "done">("fill");
  // Until the finish, the fill is a CSS animation (globals.css), so it moves
  // from the first paint, before any JavaScript; then a motion value takes over.
  const [jsFill, setJsFill] = useState(false);
  // The photo is in: it fades in over its blurred copy. Set by onLoad, or by
  // the effect when it was in before the page hydrated.
  const [photoIn, setPhotoIn] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const lettersRef = useRef<HTMLSpanElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // How far up the photo has filled the letters, in % of their height.
  const fill = useMotionValue(-8);
  const fillTo = useTransform(fill, (v) => `${v}%`);
  // The white layer over the photo, and the letters' colour once full.
  const veil = useMotionValue(1);
  const veilColor = useTransform(veil, (a) => `rgba(255, 255, 255, ${a})`);
  const ink = useMotionValue("rgb(0, 0, 0)");
  const opacity = useMotionValue(1);

  const { props: image } = getImageProps({ src: HERO_IMAGE.src, sizes: HERO_IMAGE.sizes, alt: "", fill: true, priority: true });

  useEffect(() => {
    const root = document.documentElement;
    const el = rootRef.current;
    // Skipped (decided before paint), or the page took so long to start that
    // the CSS fallback has already removed it.
    if (root.dataset.intro !== "play" || !el || performance.now() > 4500) {
      root.dataset.intro = "skip";
      const frame = requestAnimationFrame(() => setPhase("done"));
      return () => cancelAnimationFrame(frame);
    }
    el.classList.add("intro-live");

    let cancelled = false;
    const stops: (() => void)[] = [];
    const startedAt = performance.now();
    const home = window.location.pathname === "/" && window.scrollY < 8;

    // A scroll, tap or key skips ahead. Scrolling is held until it is gone,
    // or the page would move under it.
    let skip = () => {};
    const skipped = new Promise<void>((resolve) => (skip = resolve));
    let skipping = false;
    const onSkip = () => {
      skipping = true;
      skip();
    };
    const hold = (e: Event) => {
      e.preventDefault();
      onSkip();
    };
    const onKey = (e: KeyboardEvent) => {
      if ([" ", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) e.preventDefault();
      onSkip();
    };
    el.addEventListener("wheel", hold, { passive: false });
    el.addEventListener("touchmove", hold, { passive: false });
    el.addEventListener("pointerdown", onSkip);
    window.addEventListener("keydown", onKey);

    const img = imgRef.current;
    const imageLoaded = new Promise<void>((resolve) => {
      if (!img || (img.complete && img.naturalWidth > 0)) {
        requestAnimationFrame(() => setPhotoIn(true));
        return resolve();
      }
      img.addEventListener("load", () => resolve(), { once: true });
      img.addEventListener("error", () => resolve(), { once: true });
    });
    const fontLoaded = document.fonts?.ready ?? Promise.resolve();
    const ready = Promise.race([
      Promise.all([imageLoaded, fontLoaded, wait(MIN_MS - (performance.now() - startedAt))]),
      wait(MAX_MS - (performance.now() - startedAt)),
      skipped,
    ]);

    void (async () => {
      await ready;
      if (cancelled) return;
      // Take the fill over from the CSS animation, where it has got to.
      const at = parseFloat(lettersRef.current ? getComputedStyle(lettersRef.current).getPropertyValue("--fill") : "");
      const from = Number.isFinite(at) ? at : 0;
      wordRef.current?.style.setProperty("--fill", `${from}%`);
      fill.set(from);
      setJsFill(true);
      await run((done) => animate(fill, 108, { duration: skipping ? 0.25 : 0.55, ease: [0.4, 0, 0.2, 1], onComplete: done }), stops);
      if (cancelled) return;
      if (home) {
        // Full: the letters are solid black now, so they can turn to ink
        // that lightens to white as the veil lifts off the photo.
        setPhase("reveal");
        if (!skipping) await wait(160);
        const duration = skipping ? 0.45 : 0.95;
        await Promise.all([
          run((done) => animate(veil, 0, { duration, ease: EASE_IN_OUT, onComplete: done }), stops),
          run((done) => animate(ink, "rgb(255, 255, 255)", { duration, ease: EASE_IN_OUT, onComplete: done }), stops),
        ]);
        if (cancelled) return;
      }
      await run((done) => animate(opacity, 0, { duration: home ? 0.4 : 0.6, ease: "easeOut", onComplete: done }), stops);
      if (cancelled) return;
      root.dataset.intro = "skip";
      setPhase("done");
    })();

    return () => {
      cancelled = true;
      stops.forEach((stop) => stop());
      el.removeEventListener("wheel", hold);
      el.removeEventListener("touchmove", hold);
      el.removeEventListener("pointerdown", onSkip);
      window.removeEventListener("keydown", onKey);
    };
  }, [fill, veil, ink, opacity]);

  if (phase === "done") return null;

  return (
    <motion.div
      ref={rootRef}
      aria-hidden="true"
      // Lenis must not scroll the page under it.
      data-lenis-prevent
      style={{ opacity }}
      className="intro fixed top-0 left-0 z-[200] w-full h-screen overflow-hidden bg-black"
    >
      {/* The photo's colours from the first paint: a few hundred bytes of it,
          blurred, inlined in the page. The photo sharpens over it once in. */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-90 blur-2xl scale-110"
        style={{ backgroundImage: HERO_IMAGE.src.blurDataURL ? `url(${HERO_IMAGE.src.blurDataURL})` : undefined }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- the props come from next/image's getImageProps */}
      <img
        {...image}
        ref={imgRef}
        alt=""
        onLoad={() => setPhotoIn(true)}
        className={`object-cover transition-opacity duration-700 ${photoIn ? "opacity-90" : "opacity-0"}`}
      />

      <motion.div style={{ backgroundColor: veilColor }} className="absolute inset-0 mix-blend-screen">
        <div className={HERO_STACK}>
          <motion.div
            ref={wordRef}
            style={phase === "fill" ? ({ "--fill": fillTo } as MotionStyle) : { color: ink }}
            className={WORDMARK}
          >
            <span ref={lettersRef} className={phase === "fill" ? `intro-letters ${jsFill ? "intro-letters-js" : ""}` : undefined}>
              HIGHTUNIS
            </span>
          </motion.div>
          {/* Holds the bar's room, so the letters sit exactly where the hero's do. */}
          <div className={`${BAR_BOX} invisible`} />
        </div>
      </motion.div>
    </motion.div>
  );
}
