/**
 * Decides, before the page is drawn, whether the homepage hero plays its
 * entrance (globals.css, "hero entrance"): it sets <html data-intro="play">
 * or "skip". Inline in the HTML ahead of the page, so the entrance runs from
 * the very first paint and a visit that skips it never shows a frame of it.
 *
 * Once per browser tab session, and only when the visit starts on the
 * homepage. Skipped for people who ask their system to reduce motion, for
 * crawlers, and wherever sessionStorage is unavailable. A few seconds in,
 * "play" becomes "done", so going back to the homepage later in the visit
 * shows it at once instead of playing it again.
 */
export const INTRO_KEY = "ht-intro";

export const INTRO_SCRIPT = `(function(){var d=document.documentElement;try{if(location.pathname!=="/"||sessionStorage.getItem("${INTRO_KEY}")||matchMedia("(prefers-reduced-motion: reduce)").matches||/bot|crawl|spider|slurp/i.test(navigator.userAgent)){d.dataset.intro="skip";return}sessionStorage.setItem("${INTRO_KEY}","1");d.dataset.intro="play";setTimeout(function(){d.dataset.intro="done"},6000)}catch(e){d.dataset.intro="skip"}})()`;
