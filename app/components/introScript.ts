/**
 * Decides, before the page is drawn, whether this visit opens with the intro.
 * Inline in the HTML ahead of IntroLoader, so a visit that skips it never
 * shows a frame of it: it sets <html data-intro="play"> or "skip", and
 * globals.css hides the intro on "skip".
 *
 * Once per browser tab session. Skipped for people who ask their system to
 * reduce motion, for crawlers, and wherever sessionStorage is unavailable
 * (we could not remember that it already played).
 */
export const INTRO_KEY = "ht-intro";

export const INTRO_SCRIPT = `(function(){var d=document.documentElement;try{if(sessionStorage.getItem("${INTRO_KEY}")||matchMedia("(prefers-reduced-motion: reduce)").matches||/bot|crawl|spider|slurp/i.test(navigator.userAgent)){d.dataset.intro="skip";return}sessionStorage.setItem("${INTRO_KEY}","1");d.dataset.intro="play"}catch(e){d.dataset.intro="skip"}})()`;
