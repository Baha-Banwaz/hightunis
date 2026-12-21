// The home page hero and its planner bar. Client components import this, so
// it holds only their words.

import { bilingual } from "../text.ts";

/** The hero and its planner bar (client components). */
export const HERO_TEXT = bilingual(
  {
    photoAlt: "Whitewashed houses with blue doors above the Gulf of Tunis at dusk, seen from Sidi Bou Said",
    tagline: "The absolute pinnacle of luxury living & experiences.",
    scroll: "Scroll to discover",
    barTitle: "Plan your trip with our AI concierge",
    formLabel: "Plan your trip with the AI concierge",
    inputLabel: "Your dates and what you would love to see and do",
    submit: "Plan my trip",
    partners: "Partner hotels",
  },
  {
    photoAlt:
      "Maisons blanchies à la chaux aux portes bleues au-dessus du golfe de Tunis au crépuscule, vues depuis Sidi Bou Saïd",
    tagline: "Le summum de l'art de vivre et des expériences de luxe.",
    scroll: "Défilez pour découvrir",
    barTitle: "Planifiez votre voyage avec notre concierge IA",
    formLabel: "Planifiez votre voyage avec le concierge IA",
    inputLabel: "Vos dates, et ce que vous aimeriez voir et faire",
    submit: "Planifier mon voyage",
    partners: "Hôtels partenaires",
  },
);
