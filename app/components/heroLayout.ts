import { wordmarkFont } from "@/app/fonts";
import heroPhoto from "@/public/hero.jpg";

/*
 * The hero is two layers with the same layout: the HIGHTUNIS wordmark, and
 * under it the AI planner's bar, as one group a little above the centre.
 * HomeHero's screen-blended layer draws the wordmark, which turns from white
 * to a window onto the photo as the page turns white; HeroPlannerBar draws
 * the bar in the same place; and the first-visit intro (IntroLoader) draws
 * the same letters over the same photo. All lay out with these, so the
 * letters land in the same place at every width.
 */
export const HERO_STACK = "absolute inset-0 px-4 md:px-6 flex flex-col items-center justify-center pb-[20vh] md:pb-[22vh]";
export const WORDMARK = `${wordmarkFont.className} text-[13.5vw] md:text-[12vw] leading-[0.8] uppercase whitespace-nowrap tracking-[-0.05em]`;
// The gap holds the line that says what the bar is, just above it.
export const BAR_BOX = "mt-[4.5rem] md:mt-[max(6rem,7vw)] w-[min(760px,calc(100vw-2rem))] h-[60px] md:h-[68px]";

/**
 * The hero photo, as HomeHero's <Image> asks for it: the intro asks the same,
 * so it is one download. Imported, so the build also gives a tiny blurred
 * copy (blurDataURL) that the intro shows until the photo is in.
 */
export const HERO_IMAGE = { src: heroPhoto, sizes: "100vw" } as const;
