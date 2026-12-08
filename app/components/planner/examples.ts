/** Example prompts, shown under the hero bar and in the empty panel. */
export const PLANNER_EXAMPLES = [
  "4 nights in Djerba, beach + desert",
  "A week: Tunis, Hammamet, Sahara",
  "Romantic weekend in Sidi Bou Said",
];

/** One-tap refinements offered once a plan is on screen. */
export const PLANNER_REFINEMENTS = ["Make it a little cheaper", "Add one more night", "More time by the sea"];

/** Typed out, one after another, as the placeholder of the empty planner bars. */
export const PLANNER_PROMPTS = [
  // Short enough to fit the hero bar on a phone.
  "5 nights in Djerba in May…",
  "Tunis to the Sahara, a week…",
  "Honeymoon in Sidi Bou Said…",
  "Hammamet with kids in July…",
] as const;
