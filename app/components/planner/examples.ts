import type { Locale } from "@/lib/i18n/locales";

/** Typed out, one after another, as the placeholder of the empty planner bars. */
export const PLANNER_PROMPTS = [
  // Short enough to fit the hero bar on a phone.
  "5 nights in Djerba in May…",
  "Tunis to the Sahara, a week…",
  "Honeymoon in Sidi Bou Said…",
  "Hammamet with kids in July…",
] as const;

/** The same trips, for the French site; just as short. */
export const PLANNER_PROMPTS_FR = [
  "5 nuits à Djerba en mai…",
  "Tunis et le Sahara, 7 jours…",
  "Lune de miel à Sidi Bou Saïd…",
  "Hammamet en famille, juillet…",
] as const;

export const plannerPrompts = (locale: Locale): readonly string[] =>
  locale === "fr" ? PLANNER_PROMPTS_FR : PLANNER_PROMPTS;
