// The words around the region guides, in both languages: /guides and each
// guide's page (dates, contents, FAQs heading, closing links, structured
// data names). The guides' own text comes from public.guides (title_fr,
// body_fr...). English is exactly what the pages said before the French site.

import { bilingual } from "../text.ts";

export const GUIDES_TEXT = bilingual(
  {
    title: "Guides",
    description:
      "Where to stay in Tunisia, area by area: the HighTunis guides to Tunis and Djerba, with the stays we recommend in each.",
    heading: "Guides",
    guide: "Guide",
    updated: "Updated",
    read: "Read the guide",
    onThisPage: "On this page",
    faqs: "FAQs",
    comparison: "Comparison",
    /** "Stays in this guide: Where to stay in Tunis: ..." (ItemList name). */
    staysIn: (heading: string) => `Stays in this guide: ${heading}`,
    closing: {
      see: "See",
      everyStayIn: (region: string) => `every stay we list in ${region}`,
      browse: "Browse",
      collection: "the full collection",
      or: ", or",
      ask: "ask the concierge",
      suits: "what suits your dates. More in",
      ourGuides: "our guides",
    },
  },
  {
    title: "Guides",
    description:
      "Où loger en Tunisie, quartier par quartier : les guides HighTunis de Tunis et de Djerba, avec les hôtels, dars et villas que nous recommandons dans chacun.",
    heading: "Guides",
    guide: "Guide",
    updated: "Mis à jour le",
    read: "Lire le guide",
    onThisPage: "Sur cette page",
    faqs: "Questions fréquentes",
    comparison: "Comparatif",
    staysIn: (heading: string) => `Les séjours de ce guide : ${heading}`,
    closing: {
      see: "Voir",
      everyStayIn: (region: string) => `tous nos séjours ${region}`,
      browse: "Parcourir",
      collection: "toute la collection",
      or: ", ou",
      ask: "demander à la conciergerie",
      suits: "ce qui convient à vos dates. D'autres idées dans",
      ourGuides: "nos guides",
    },
  },
);
