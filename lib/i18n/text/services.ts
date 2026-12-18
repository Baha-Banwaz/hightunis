// The Agency Services page. The services themselves (title, description) come
// from the services table; these are the words around them.

import { bilingual } from "../text.ts";

export const SERVICES_TEXT = bilingual(
  {
    title: "Agency Services",
    description:
      "The HighTunis agency division: digital curation, influencer placement and brand identity, built for Tunisia's hotels, restaurants and private estates.",
    crumb: "Agency",
    heading: "Agency Div.",
    tagline: "Bespoke strategy and digital architecture for hospitality pioneers.",
    // "The same standard applied to [the properties we represent], and the reason [the company exists]."
    standard: ["The same standard applied to", "the properties we represent", ", and the reason", "the company exists", "."] as [
      string,
      string,
      string,
      string,
      string,
    ],
    empty: "No services available",
    /** Followed by the service's name. */
    inquire: "Inquire about",
    og: {
      alt: "Agency Division | HighTunis",
      eyebrow: "Agency",
      title: "Agency Division",
      subtitle: "Digital curation, influencer placement and brand identity for Tunisia's hospitality tier.",
    },
  },
  {
    title: "Services de l'agence",
    description:
      "La division agence de HighTunis : curation digitale, placement d'influenceurs et identité de marque, pour les hôtels, restaurants et domaines privés de Tunisie.",
    crumb: "Agence",
    heading: "Agence",
    tagline: "Stratégie sur mesure et architecture digitale pour les pionniers de l'hôtellerie.",
    standard: [
      "La même exigence que pour",
      "les établissements que nous représentons",
      ", et la raison pour laquelle",
      "l'entreprise existe",
      ".",
    ],
    empty: "Aucun service disponible",
    inquire: "Se renseigner sur",
    og: {
      alt: "Division agence | HighTunis",
      eyebrow: "Agence",
      title: "Division agence",
      subtitle: "Curation digitale, placement d'influenceurs et identité de marque pour l'hôtellerie haut de gamme en Tunisie.",
    },
  },
);
