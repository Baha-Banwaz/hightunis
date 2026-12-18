// The AI trip planner's words in both languages: the chat, the plan cards,
// "Request this plan", the errors, and how prices, dates and hours are
// written. English is exactly what the planner said before the French site.
//
// The server sends each error as a code with its words in the guest's
// language; the browser shows the words for the code from this table, so an
// error that comes before the server knows the language (too many requests)
// is still in French on /fr.

import { bilingual, plural } from "../text.ts";
import type { Locale } from "../locales.ts";

/** Every error the planner can show, by the code the server or the browser gives it. */
export const PLANNER_ERRORS = bilingual(
  {
    rate_limited: "You've planned a lot this hour. Please try again a little later, or write to us directly.",
    unavailable: "The planner is not available right now.",
    too_large: "Request is too large",
    invalid: "Invalid request",
    empty: "Tell us a little about your trip",
    too_long: "Please keep it under 2,000 characters",
    session_full: "This conversation is getting long. Start a new plan, or request this one and we'll take it from here.",
    busy: "Our concierge is very busy at the moment. Please try again in a minute.",
    failed: "Something went wrong on our side. Please try again.",
    slow: "This is taking longer than it should. Please try again, perhaps with one destination at a time.",
    stopped: "Stopped.",
    refusal: "I'm not able to help with that request. Please try describing your trip differently.",
    cut_short: "The reply was cut short. Please try again.",
    slow_round: "This is taking longer than it should. Please try again.",
    unfinished: "I could not finish this plan in one go. Try asking for one part of the trip at a time.",
    // In the browser only.
    generic: "Something went wrong. Please try again.",
    interrupted: "The connection was interrupted. Please try again.",
    offline: "You seem to be offline. Please check your connection.",
  },
  {
    rate_limited: "Vous avez demandé beaucoup de programmes cette heure-ci. Réessayez un peu plus tard, ou écrivez-nous directement.",
    unavailable: "Le planificateur n'est pas disponible pour le moment.",
    too_large: "La demande est trop longue",
    invalid: "Demande invalide",
    empty: "Dites-nous quelques mots sur votre voyage",
    too_long: "Merci de rester sous les 2 000 caractères",
    session_full: "Cette conversation devient longue. Recommencez, ou demandez ce programme et nous prendrons le relais.",
    busy: "Notre concierge est très sollicité en ce moment. Réessayez dans une minute.",
    failed: "Une erreur est survenue de notre côté. Veuillez réessayer.",
    slow: "Cela prend plus de temps que prévu. Réessayez, par exemple avec une seule destination à la fois.",
    stopped: "Arrêté.",
    refusal: "Je ne peux pas vous aider pour cette demande. Essayez de décrire votre voyage autrement.",
    cut_short: "La réponse a été interrompue. Veuillez réessayer.",
    slow_round: "Cela prend plus de temps que prévu. Veuillez réessayer.",
    unfinished: "Je n'ai pas pu terminer ce programme d'un coup. Demandez une partie du voyage à la fois.",
    generic: "Une erreur est survenue. Veuillez réessayer.",
    interrupted: "La connexion a été interrompue. Veuillez réessayer.",
    offline: "Vous semblez hors ligne. Vérifiez votre connexion.",
  },
);

export type PlannerErrorCode = keyof (typeof PLANNER_ERRORS)["en"];

const isErrorCode = (code: unknown): code is PlannerErrorCode =>
  typeof code === "string" && Object.prototype.hasOwnProperty.call(PLANNER_ERRORS.en, code);

/** The words for an error code in this language, or the server's own words for a code this table lacks. */
export function plannerErrorText(locale: Locale, code: unknown, fallback: string | undefined): string {
  if (isErrorCode(code)) return PLANNER_ERRORS[locale][code];
  return fallback ?? PLANNER_ERRORS[locale].generic;
}

/** The chat: header, composer, the empty screen and the working lines. */
export const PLANNER_TEXT = bilingual(
  {
    title: "HighTunis concierge",
    log: "Conversation with the HighTunis concierge",
    newPlan: "New plan",
    minimise: "Minimise the trip planner",
    minimiseTitle: "Minimise. Your conversation stays.",
    refineLabel: "Refine your plan",
    startLabel: "Your dates and what you would love to do",
    askChange: "Ask for a change…",
    stop: "Stop",
    send: "Send",
    disclaimer: "AI concierge. Prices are indicative until HighTunis confirms them.",
    orbBusy: "Planning your trip…",
    orbReady: "Your reply is ready",
    open: (note: string | null) => `Open the trip planner${note ? `: ${note}` : ""}`,
    emptyTitle: "Where would you like to go?",
    emptyBody:
      "Tell us when you are coming and what you would love to see and do. We come back with a day-by-day plan, our own villas and dars first, with indicative prices you can refine. Nothing is booked until you ask us to.",
    // What the guest reads while the concierge works: friendly, not the tool
    // calls behind it. One every couple of seconds, in this order.
    thinking: [
      "Reading your wishes…",
      "Sketching your route…",
      "Looking for stays you will love…",
      "Comparing hotels and prices…",
      "Finding the best-rated tours…",
      "Checking the drive between towns…",
      "Matching each day to your pace…",
      "Picking the places locals love…",
      "Checking dates and availability…",
      "Adding the finishing touches…",
    ],
    writing: "Writing your plan…",
    working: "The concierge is working on your plan",
    concierge: "Concierge",
    earlier: "Earlier version of your plan",
    latestBelow: ". The latest is below.",
    showIt: "Show it",
    hideIt: "Hide it",
    tryAgain: "Try again",
    /** Sent as the guest's message by "Add more experiences". */
    addMoreMessage: "Please add more experiences to my plan.",
  },
  {
    title: "Concierge HighTunis",
    log: "Conversation avec le concierge HighTunis",
    // Short enough to sit beside the title on a phone.
    newPlan: "Recommencer",
    minimise: "Réduire le planificateur de voyage",
    minimiseTitle: "Réduire. Votre conversation est conservée.",
    refineLabel: "Affiner votre programme",
    startLabel: "Vos dates, et ce que vous aimeriez faire",
    askChange: "Demandez une modification…",
    stop: "Arrêter",
    send: "Envoyer",
    disclaimer: "Concierge IA. Les prix sont indicatifs jusqu'à leur confirmation par HighTunis.",
    orbBusy: "Préparation de votre voyage…",
    orbReady: "Votre réponse est prête",
    open: (note: string | null) => `Ouvrir le planificateur de voyage${note ? ` : ${note}` : ""}`,
    emptyTitle: "Où aimeriez-vous aller ?",
    emptyBody:
      "Dites-nous quand vous venez, et ce que vous aimeriez voir et faire. Nous vous proposons un programme jour par jour, nos propres villas et dars en premier, avec des prix indicatifs que vous pouvez affiner. Rien n'est réservé tant que vous ne nous le demandez pas.",
    thinking: [
      "Lecture de vos envies…",
      "Esquisse de votre itinéraire…",
      "Recherche d'adresses qui vous plairont…",
      "Comparaison des hôtels et des prix…",
      "Recherche des excursions les mieux notées…",
      "Vérification des trajets entre les villes…",
      "Chaque journée à votre rythme…",
      "Les adresses préférées des habitants…",
      "Vérification des dates et des disponibilités…",
      "Les dernières touches…",
    ],
    writing: "Rédaction de votre programme…",
    working: "Le concierge prépare votre programme",
    concierge: "Concierge",
    earlier: "Version précédente de votre programme",
    latestBelow: ". La plus récente est ci-dessous.",
    showIt: "Afficher",
    hideIt: "Masquer",
    tryAgain: "Réessayer",
    addMoreMessage: "Merci d'ajouter d'autres activités à mon programme.",
  },
);

/** The three transport choices on the day cards and in "Request this plan". */
type AddOnWords = { airport_pickup: string; airport_dropoff: string; private_driver: string };

/** The plan: day cards, rows, totals and the notes under them. */
export const PLAN_TEXT = bilingual(
  {
    book: "Book",
    newTab: "(opens in a new tab)",
    arranges: "HighTunis arranges it",
    departure: "Departure",
    day: (n: number) => `Day ${n}`,
    dayOf: (n: number, total: number, date: string) => `Day ${n} of ${total}, ${date}`,
    departureOn: (date: string) => `Departure, ${date}`,
    /** On the day cards' switches. */
    addOn: { airport_pickup: "Airport pickup", airport_dropoff: "Airport drop-off", private_driver: "Private driver" } as AddOnWords,
    removed: "Removed from your plan",
    addBack: "Add back",
    /** Read by screen readers between "Tunis →" and "Djerba". */
    to: "to",
    about: (hours: string) => `about ${hours} h`,
    vehicle: (count: number, vehicle: string) => `${count > 1 ? `${count} × ` : ""}private ${vehicle}`,
    priceOnRequest: "Price on request",
    forGuests: (n: number) => `for ${n} guest${n === 1 ? "" : "s"}`,
    from: "from ",
    perPerson: "per person",
    remove: (title: string) => `Remove ${title} from your plan`,
    removeTitle: "Remove from your plan",
    nights: (n: number) => `${n} night${n === 1 ? "" : "s"}`,
    freeCancellation: "Free cancellation",
    nonRefundable: "Non-refundable",
    partner: "HighTunis partner",
    atHotel: (price: string) => `+ ${price} at the hotel`,
    nightAt: "Night at ",
    checkOutOf: "Check out of ",
    transport: "Transport",
    transportFor: (date: string) => `Transport for ${date}`,
    quotes: "HighTunis quotes it with your plan",
    guests: (n: number) => `${n} guest${n === 1 ? "" : "s"}`,
    dayByDay: "Day by day",
    moreTitle: "Want more to do?",
    moreBody: "The concierge can add more experiences to your days and keep the rest of your plan.",
    moreButton: "Add more experiences",
    alsoInPlan: "Also in your plan",
    goodToKnow: "Good to know",
    totalTitle: "Indicative total",
    stays: "Stays",
    transfers: "Transfers",
    experiences: "Experiences",
    plusOnRequest: " + on request",
    onRequest: "On request",
    addOns: (n: number) => `Transport add-ons (${n})`,
    pendingTransfers: (n: number) =>
      `${n === 1 ? "The transfer marked price on request is" : "Transfers marked price on request are"} not in the total; HighTunis quotes ${n === 1 ? "it" : "them"} when confirming your plan.`,
    addOnsQuoted: "Transport add-ons are quoted by HighTunis too.",
    localTaxes: (price: string) => `Plus ${price} in local taxes paid at the hotels.`,
    partnerItems: (price: string) => `Items marked Book (${price}) are booked and paid directly with our partners.`,
    partnerCheckout:
      "Book opens the partner's checkout for the room in your plan; prices can change until you book, and experience pages may show them in your own currency.",
    arrangesRest: (rest: string | null) =>
      `HighTunis arranges ${rest ? `the rest (${rest})` : "all of it"} and confirms availability and price with you before anything is booked.`,
    indicative: "Prices are indicative until confirmed.",
    total: "Total",
    request: "Request this plan",
  },
  {
    book: "Réserver",
    newTab: "(s'ouvre dans un nouvel onglet)",
    arranges: "Organisé par HighTunis",
    departure: "Départ",
    day: (n: number) => `Jour ${n}`,
    dayOf: (n: number, total: number, date: string) => `Jour ${n} sur ${total}, ${date}`,
    departureOn: (date: string) => `Départ, ${date}`,
    addOn: { airport_pickup: "Accueil à l'aéroport", airport_dropoff: "Transfert vers l'aéroport", private_driver: "Chauffeur privé" },
    removed: "Retiré de votre programme",
    addBack: "Remettre",
    to: "vers",
    about: (hours: string) => `environ ${hours} h`,
    vehicle: (count: number, vehicle: string) => `${count > 1 ? `${count} × ` : ""}${VEHICLES_FR[vehicle] ?? `véhicule privé (${vehicle})`}`,
    priceOnRequest: "Prix sur demande",
    forGuests: (n: number) => `pour ${n} ${plural(n, "voyageur", "voyageurs")}`,
    from: "dès ",
    perPerson: "par personne",
    remove: (title: string) => `Retirer ${title} de votre programme`,
    removeTitle: "Retirer de votre programme",
    nights: (n: number) => `${n} ${plural(n, "nuit", "nuits")}`,
    freeCancellation: "Annulation gratuite",
    nonRefundable: "Non remboursable",
    partner: "Partenaire HighTunis",
    atHotel: (price: string) => `+ ${price} à l'hôtel`,
    // "Nuit : Dar Said", which reads right before any name ("à l'", "d'" would depend on it).
    nightAt: "Nuit : ",
    checkOutOf: "Départ : ",
    transport: "Transport",
    transportFor: (date: string) => `Transport du ${date}`,
    quotes: "Chiffré par HighTunis avec votre programme",
    guests: (n: number) => `${n} ${plural(n, "voyageur", "voyageurs")}`,
    dayByDay: "Jour par jour",
    moreTitle: "Envie d'en faire plus ?",
    moreBody: "Le concierge peut ajouter des activités à vos journées en gardant le reste de votre programme.",
    moreButton: "Ajouter des activités",
    alsoInPlan: "Aussi dans votre programme",
    goodToKnow: "Bon à savoir",
    totalTitle: "Total indicatif",
    stays: "Hébergements",
    transfers: "Transferts",
    experiences: "Activités",
    plusOnRequest: " + sur demande",
    onRequest: "Sur demande",
    addOns: (n: number) => `Transports ajoutés (${n})`,
    pendingTransfers: (n: number) =>
      n === 1
        ? "Le transfert marqué « Prix sur demande » n'est pas inclus dans le total ; HighTunis le chiffre en confirmant votre programme."
        : "Les transferts marqués « Prix sur demande » ne sont pas inclus dans le total ; HighTunis les chiffre en confirmant votre programme.",
    addOnsQuoted: "Les transports ajoutés sont aussi chiffrés par HighTunis.",
    localTaxes: (price: string) => `Plus ${price} de taxes locales, payées dans les hôtels.`,
    partnerItems: (price: string) =>
      `Les éléments marqués « Réserver » (${price}) se réservent et se paient directement auprès de nos partenaires.`,
    partnerCheckout:
      "« Réserver » ouvre la page de paiement du partenaire pour la chambre de votre programme ; les prix peuvent changer jusqu'à la réservation, et les pages des activités peuvent les afficher dans votre devise.",
    arrangesRest: (rest: string | null) =>
      `HighTunis organise ${rest ? `le reste (${rest})` : "l'ensemble"} et vous confirme disponibilités et prix avant toute réservation.`,
    indicative: "Les prix sont indicatifs jusqu'à confirmation.",
    total: "Total",
    request: "Demander ce programme",
  },
);

/**
 * The usual meal plans as LiteAPI names them, in French. Anything else (and
 * every room name) is the supplier's own text and stays as it comes.
 */
const BOARDS_FR: Record<string, string> = {
  "room only": "Logement seul",
  "bed and breakfast": "Petit-déjeuner inclus",
  "breakfast included": "Petit-déjeuner inclus",
  "half board": "Demi-pension",
  "full board": "Pension complète",
  "all inclusive": "Tout compris",
};

/** A meal plan in this language: French for the usual ones, as given otherwise. */
export function boardIn(locale: Locale, board: string | null): string | null {
  if (!board || locale === "en") return board;
  return BOARDS_FR[board.trim().toLowerCase()] ?? board;
}

/** The vehicles of transfer_prices (sedan, van, 4x4), in French. */
const VEHICLES_FR: Record<string, string> = {
  sedan: "berline privée",
  van: "van privé",
  "4x4": "4x4 privé",
};

/** "Request this plan": the form, its summary lists and what it says once sent. */
export const ENQUIRY_TEXT = bilingual(
  {
    title: "Request this plan",
    intro: "We confirm everything by hand before anything is booked. No payment is taken here.",
    addedTransport: "Transport you added",
    priceOnRequest: "price on request",
    removedExperiences: "Experiences you removed",
    removedTransport: "Transport you removed",
    /** The add-ons as the request lists them. */
    addOn: { airport_pickup: "Airport pickup", airport_dropoff: "Airport drop-off", private_driver: "Private driver for the day" } as AddOnWords,
    name: "Name",
    email: "Email",
    phone: "Phone (with country code)",
    notes: "Anything we should know (optional)",
    sending: "Sending…",
    send: "Send my request",
    back: "Back",
    sentTitle: "Request received",
    sentBody:
      "Thank you. Your plan is with our concierge, who will confirm availability and prices with you directly, usually within a day.",
    sentPartner: " Items marked Book can be reserved straight away on our partners' pages.",
    consent: "Please confirm you are happy for us to contact you about this enquiry.",
    failed: "We could not send your request. Please try again.",
    offline: "You seem to be offline. Please check your connection and try again.",
  },
  {
    title: "Demander ce programme",
    intro: "Nous confirmons tout nous-mêmes avant toute réservation. Aucun paiement n'est demandé ici.",
    addedTransport: "Transports ajoutés",
    priceOnRequest: "prix sur demande",
    removedExperiences: "Activités retirées",
    removedTransport: "Transports retirés",
    addOn: {
      airport_pickup: "Accueil à l'aéroport",
      airport_dropoff: "Transfert vers l'aéroport",
      private_driver: "Chauffeur privé pour la journée",
    },
    name: "Nom",
    email: "E-mail",
    phone: "Téléphone (avec l'indicatif du pays)",
    notes: "Autre chose à nous dire (facultatif)",
    sending: "Envoi…",
    send: "Envoyer ma demande",
    back: "Retour",
    sentTitle: "Demande reçue",
    sentBody:
      "Merci. Votre programme est entre les mains de notre concierge, qui vous confirmera directement disponibilités et prix, en général sous 24 heures.",
    sentPartner: " Les éléments marqués « Réserver » peuvent être réservés tout de suite sur les pages de nos partenaires.",
    consent: "Veuillez confirmer que nous pouvons vous contacter au sujet de cette demande.",
    failed: "Nous n'avons pas pu envoyer votre demande. Veuillez réessayer.",
    offline: "Vous semblez hors ligne. Vérifiez votre connexion et réessayez.",
  },
);

/** The errors /api/planner/enquiry gives in French, by its code and, for a field, the field. */
const ENQUIRY_ERRORS_FR = {
  rate_limited: "Trop d'envois. Veuillez réessayer plus tard.",
  too_large: "La demande est trop longue.",
  invalid: "Demande invalide.",
  failed: "Nous n'avons pas pu enregistrer votre demande. Veuillez réessayer.",
  no_plan: "Il n'y a pas encore de programme à envoyer. Demandez d'abord un programme au concierge.",
  fields: {
    sessionId: "Ce programme a expiré. Veuillez recommencer.",
    name: "Veuillez indiquer votre nom.",
    email: "Veuillez indiquer un e-mail valide.",
    phone: "Veuillez indiquer un numéro de téléphone valide.",
    notes: "Votre message est trop long.",
    consent: "Veuillez confirmer que nous pouvons vous contacter au sujet de cette demande.",
  } as Record<string, string>,
} as const;

/**
 * What "Request this plan" shows when the server says no. English shows the
 * server's own words, as before; French shows the words for its code.
 */
export function enquiryErrorText(locale: Locale, data: { error?: unknown; code?: unknown; field?: unknown } | null): string {
  const fallback = ENQUIRY_TEXT[locale].failed;
  if (locale === "en") return typeof data?.error === "string" ? data.error : fallback;
  const code = data?.code;
  if (code === "field") return (typeof data?.field === "string" && ENQUIRY_ERRORS_FR.fields[data.field]) || ENQUIRY_ERRORS_FR.invalid;
  if (code === "rate_limited" || code === "too_large" || code === "invalid" || code === "failed" || code === "no_plan") {
    return ENQUIRY_ERRORS_FR[code];
  }
  return fallback;
}

// --- prices, dates and hours --------------------------------------------------

/** How the plan writes its numbers. English keeps en-GB, as before: "€240", "Mon 12 May". */
export type PlanFormat = {
  /** Whole euros: "€240", "240 €". */
  eur: (n: number) => string;
  /** As the partner shows them: "€61", or "€60.95" when there are cents. */
  eurExact: (n: number) => string;
  /** "Mon 12 May", "lun. 12 mai". */
  shortDate: (iso: string) => string;
  /** "Monday 12 May", "lundi 12 mai". */
  longDate: (iso: string) => string;
  /** Hours to the nearest half: "about 3.5 h", "environ 3,5 h"; null for none. */
  hours: (minutes: number | null) => string | null;
  /** A count: "1,234", "1 234". */
  count: (n: number) => string;
  /** A review score to one decimal: "4.9", "4,9". */
  rating: (n: number) => string;
};

function makeFormat(locale: Locale): PlanFormat {
  const intl = locale === "fr" ? "fr-FR" : "en-GB";
  const eurFormat = new Intl.NumberFormat(intl, { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const centsFormat = new Intl.NumberFormat(intl, { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const short = new Intl.DateTimeFormat(intl, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const long = new Intl.DateTimeFormat(intl, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const date = (f: Intl.DateTimeFormat) => (iso: string) => {
    const d = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? iso : f.format(d);
  };
  const eur = (n: number) => eurFormat.format(n);
  const text = PLAN_TEXT[locale];
  return {
    eur,
    eurExact: (n) => (Number.isInteger(n) ? eur(n) : centsFormat.format(n)),
    shortDate: date(short),
    longDate: date(long),
    hours: (minutes) => (minutes ? text.about((Math.round(minutes / 30) / 2).toLocaleString(locale === "fr" ? "fr-FR" : "en-GB")) : null),
    count: (n) => n.toLocaleString(intl),
    rating: (n) => (locale === "fr" ? n.toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : n.toFixed(1)),
  };
}

const FORMATS: Record<Locale, PlanFormat> = { en: makeFormat("en"), fr: makeFormat("fr") };

export const planFormat = (locale: Locale): PlanFormat => FORMATS[locale];
