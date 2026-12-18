// The home page's words. The English is the page as it has always read; the
// French says the same thing, nothing added. The FAQ answers are the owner's
// own: the French follows them sentence by sentence.

import { bilingual, plural } from "../text.ts";
import type { FaqItem } from "../../../app/components/Faq.tsx";

export const HOME_TEXT = bilingual(
  {
    metaDescription:
      "HighTunis curates Tunisia's best-rated hotels, dars and private villas, from Tabarka and Tunis to Djerba and the Sahara, with live prices. The concierge replies directly.",
    collectionHeading: ["Curated", "stays"] as [string, string],
    viewAll: "View All",
    noStays: "No stays available",
    moreStays: (n: number) => `${n} more ${plural(n, "stay", "stays")}`,
    discoverAll: "Discover All Stays",
    priceOnRequest: "Price on request",
    agencyHeading: ["Beyond", "Real Estate"] as [string, string],
    agencyBody:
      "Our private agency division handles digital curation, influencer placement, and high-end brand identity for Tunisia's elite hospitality tier.",
    agencyLink: "View Agency Services",
    tilesAlt: "Hand-painted blue and white ceramic tiles with floral and arabesque motifs",
    faqHeading: "Questions",
  },
  {
    metaDescription:
      "Les hôtels, dars et villas privées les mieux notés de Tunisie, de Tabarka à Djerba et au Sahara, avec prix en direct. La conciergerie vous répond directement.",
    collectionHeading: ["Notre", "sélection"],
    viewAll: "Tout voir",
    noStays: "Aucun séjour disponible",
    moreStays: (n: number) => (n === 1 ? "1 autre séjour" : `${n} autres séjours`),
    discoverAll: "Découvrir tous les séjours",
    priceOnRequest: "Prix sur demande",
    agencyHeading: ["Au-delà de", "l'immobilier"],
    agencyBody:
      "Notre division agence prend en charge la curation digitale, les collaborations avec les influenceurs et l'identité de marque haut de gamme des plus belles adresses hôtelières de Tunisie.",
    agencyLink: "Voir les services de l'agence",
    tilesAlt: "Carreaux de céramique peints à la main, bleus et blancs, à motifs floraux et arabesques",
    faqHeading: "Questions",
  },
);

/** The owner's FAQ (FAQ_ITEMS in app/components/Faq.tsx), in French. */
export const FAQ_ITEMS_FR: FaqItem[] = [
  {
    question: "Comment se passe une réservation ?",
    answer:
      "Vous nous envoyez une demande avec vos dates et l'établissement qui vous intéresse. Nous en parlons ensemble, puis nous réservons directement auprès de l'établissement en votre nom et revenons vers vous pour confirmer. Vous traitez avec nous du début à la fin, pas avec l'établissement.",
  },
  {
    question: "Qu'est-ce qui est inclus dans un séjour ?",
    answer:
      "Le séjour lui-même, tel qu'il est présenté. Les transferts aéroport aller-retour et un chauffeur privé pendant toute la durée du séjour sont proposés en option, à un prix fixé à part selon l'établissement et la durée du séjour. Dites-nous ce dont vous avez besoin dans votre demande et nous vous ferons un devis.",
  },
  {
    question: "Puis-je annuler ?",
    answer:
      "Oui. Les annulations suivent les conditions propres à chaque établissement, que nous vous confirmons par écrit avant toute réservation : vous savez toujours à quoi vous en tenir.",
  },
  {
    question: "Combien de temps à l'avance faut-il réserver ?",
    answer:
      "Au moins deux jours avant l'arrivée, pour que nous ayons le temps de vous appeler et de tout confirmer avec vous et avec l'établissement. Davantage pour les dates de haute saison ou certains établissements.",
  },
  {
    question: "Travaillez-vous avec des établissements hors de votre collection ?",
    answer:
      "Oui. La collection est ce que nous présentons publiquement, mais si vous avez une adresse en tête ou un type de séjour en particulier, demandez-nous.",
  },
];
