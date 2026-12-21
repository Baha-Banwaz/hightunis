// The About page. The English is the page as it has always read; the French
// says the same facts (2022, Mahdia, how booking works), nothing added.
// Text next to the brand name is split around it, because the name is a
// component that keeps browser translators off it.

import { bilingual, plural } from "../text.ts";
import { SITE_CONFIG } from "../../site-config.ts";
import { SITE_TEXT } from "./shell.ts";

const { foundedYear: year, headquarters: hq } = SITE_CONFIG;

export const ABOUT_TEXT = bilingual(
  {
    title: "About",
    description: SITE_CONFIG.summary as string,
    crumb: "About",
    eyebrow: "The Brand",
    heading: ["Elevating", "Tunisian", "Luxury"] as [string, string, string],
    photoAlt: "Whitewashed courtyard with arches, a potted palm beside a white staircase and a turquoise pool",
    storyHeading: "The Mediterranean's Best Kept Secret.",
    story: [
      "For decades, Tunisia was cast aside as a mass-market destination. All-inclusive resorts dominated the narrative.",
      "But hidden behind the whitewashed walls of Sidi Bou Said, deep within the palm groves of Tozeur, and anchored in the marinas of Bizerte, lies an entirely different world. A world of uncompromising exclusivity.",
    ],
    /** Follows the brand name. */
    storyBrand:
      " is the digital bridge to this world. We curate residential estates, boutique hotels and bespoke luxury services across the nation, and we hand-pick what we represent.",
    founded: "Founded",
    headquarters: "Headquarters",
    /** Follows the brand name. */
    glanceHeading: " at a glance",
    whatWeDo: "What we do",
    whatWeDoText: "A Tunisia luxury travel concierge and booking service, plus a hospitality marketing agency.",
    foundedBased: "Founded and based",
    foundedBasedText: `Founded in ${year}, based in ${hq.line1}, ${hq.line2}. We cover the whole of Tunisia.`,
    collection: "The collection",
    stays: (n: number, count: string) => `${count} ${plural(n, "stay", "stays")}`,
    collectionRest: " across the country: boutique hotels, dars and private villas.",
    howBooking: "How booking works",
    twoWays: "Two ways to book:",
    online: "Instantly online.",
    onlineText: " Many hotels can be booked straight away with the Book button on their page.",
    throughUs: "Through us.",
    throughUsText: " Send us an enquiry and we book directly with the property on your behalf, then confirm back to you.",
    notes: [
      "Airport transfers and a private driver are optional paid add-ons.",
      "We need at least two days' notice before arrival.",
      "We can also arrange stays outside the listed collection.",
    ],
    properties: "The properties",
    propertiesText: "We hand-pick every property we represent.",
    contact: "Contact",
    newTab: " (opens in a new tab)",
    og: {
      alt: "Elevating Tunisian Luxury | HighTunis",
      eyebrow: "About",
      title: "Elevating Tunisian Luxury",
      subtitle: `Founded ${year}, based in ${hq.line1}. The digital bridge to Tunisia's hidden estates.`,
    },
  },
  {
    title: "À propos",
    description: SITE_TEXT.fr.summary,
    crumb: "À propos",
    eyebrow: "La marque",
    heading: ["Sublimer", "le luxe", "tunisien"],
    photoAlt:
      "Cour blanchie à la chaux avec des arcades, un palmier en pot près d'un escalier blanc et une piscine turquoise",
    storyHeading: "Le secret le mieux gardé de la Méditerranée.",
    story: [
      "Pendant des décennies, la Tunisie a été reléguée au rang de destination de masse. Les complexes tout compris dominaient le récit.",
      "Mais derrière les murs blanchis à la chaux de Sidi Bou Saïd, au cœur des palmeraies de Tozeur et dans les marinas de Bizerte, se cache un tout autre monde. Un monde d'une exclusivité sans compromis.",
    ],
    storyBrand:
      " est la passerelle numérique vers ce monde. Nous sélectionnons des propriétés résidentielles, des hôtels de charme et des services de luxe sur mesure dans tout le pays, et nous sélectionnons avec soin ce que nous représentons.",
    founded: "Fondée en",
    headquarters: "Siège",
    glanceHeading: " en bref",
    whatWeDo: "Ce que nous faisons",
    whatWeDoText:
      "Une conciergerie de voyage de luxe et un service de réservation en Tunisie, ainsi qu'une agence de marketing hôtelier.",
    foundedBased: "Création et siège",
    foundedBasedText: `Fondée en ${year}, basée à ${hq.line1}, en Tunisie. Nous couvrons toute la Tunisie.`,
    collection: "La collection",
    stays: (n: number, count: string) => `${count} ${plural(n, "séjour", "séjours")}`,
    collectionRest: " dans tout le pays : hôtels de charme, dars et villas privées.",
    howBooking: "Comment réserver",
    twoWays: "Deux façons de réserver :",
    online: "Immédiatement en ligne.",
    onlineText: " De nombreux hôtels se réservent tout de suite avec le bouton Réserver de leur page.",
    throughUs: "Par notre intermédiaire.",
    throughUsText:
      " Envoyez-nous une demande : nous réservons directement auprès de l'établissement en votre nom, puis nous vous confirmons la réservation.",
    notes: [
      "Les transferts aéroport et un chauffeur privé sont des options payantes.",
      "Nous avons besoin d'au moins deux jours de préavis avant l'arrivée.",
      "Nous pouvons aussi organiser des séjours hors de la collection présentée.",
    ],
    properties: "Les établissements",
    propertiesText: "Nous sélectionnons avec soin chaque établissement que nous représentons.",
    contact: "Contact",
    newTab: " (s'ouvre dans un nouvel onglet)",
    og: {
      alt: "Sublimer le luxe tunisien | HighTunis",
      eyebrow: "À propos",
      title: "Sublimer le luxe tunisien",
      subtitle: `Fondée en ${year}, basée à ${hq.line1}. La passerelle numérique vers les adresses cachées de la Tunisie.`,
    },
  },
);
