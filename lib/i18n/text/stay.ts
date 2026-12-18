// The words of /listings and the stay pages, in both languages: the list and
// its filters, a stay's page, its booking panel, the estates' request form,
// the photo gallery and the date picker. English is exactly what the pages
// said before the French site; each table is its own export, so a client
// component ships only the words it uses.

import { bilingual, plural } from "../text.ts";
import { CONTACT_CONSENT_TEXT, CONTACT_CONSENT_TEXT_FR } from "../../consent.ts";

/** /listings, rendered on the server. */
export const LISTINGS_TEXT = bilingual(
  {
    title: "The Collection",
    description:
      "Tunisia's best-rated hotels, dars and private villas in every region, from Tabarka and Tunis to Djerba, Tozeur and the Sahara, with live prices and a concierge on hand.",
    heading: "The Collection",
    priceOnRequest: "Price on request",
    og: {
      alt: "The Collection | HighTunis",
      eyebrow: "The Collection",
      title: "The Collection",
      subtitle: "Villas, hotels, yachts and restaurants across Tunisia, from Sidi Bou Said to Port El Kantaoui.",
    },
  },
  {
    title: "La Collection",
    description:
      "Toute notre sélection en Tunisie : hôtels, dars et villas privées dans chaque région, de Tabarka et Tunis à Djerba, Tozeur et au Sahara, avec prix en direct.",
    heading: "La Collection",
    priceOnRequest: "Prix sur demande",
    og: {
      alt: "La Collection | HighTunis",
      eyebrow: "La Collection",
      title: "La Collection",
      subtitle: "Villas, hôtels, yachts et restaurants partout en Tunisie, de Sidi Bou Saïd à Port El Kantaoui.",
    },
  },
);

/** The /listings filters (a client component). */
export const FILTER_TEXT = bilingual(
  {
    region: "Region",
    allTunisia: (n: number) => `All of Tunisia (${n})`,
    kindGroup: "Kind of stay",
    allStays: "All stays",
    count: (n: number) => (n === 1 ? "1 stay" : `${n} stays`),
    newTo: (place: string) => `New to ${place}?`,
    readGuide: "Read our guide to where to stay.",
    gridHeading: "Stays and estates",
    empty: "Nothing of this kind here yet. Try another region, or ask our concierge.",
  },
  {
    region: "Région",
    allTunisia: (n: number) => `Toute la Tunisie (${n})`,
    kindGroup: "Type de séjour",
    allStays: "Tous les séjours",
    count: (n: number) => `${n} ${plural(n, "séjour", "séjours")}`,
    newTo: (place: string) => `Vous découvrez ${place} ?`,
    readGuide: "Lisez notre guide pour choisir où loger.",
    gridHeading: "Séjours et domaines",
    empty: "Rien de ce type ici pour le moment. Essayez une autre région, ou demandez à notre conciergerie.",
  },
);

/** A card on /listings. */
export const CARD_TEXT = bilingual({ explore: "Explore" }, { explore: "Découvrir" });

/** The highlights on a stay's page (lib/hotels/content.ts facilityHighlights), in French. */
export const HIGHLIGHTS_FR: Readonly<Record<string, string>> = {
  Beach: "Plage",
  "Swimming pool": "Piscine",
  Spa: "Spa",
  Hammam: "Hammam",
  Thalasso: "Thalasso",
  "Fitness centre": "Salle de sport",
  Restaurant: "Restaurant",
  Bar: "Bar",
  "Room service": "Service en chambre",
  "Airport shuttle": "Navette aéroport",
  "Free WiFi": "Wi-Fi gratuit",
  Garden: "Jardin",
  Terrace: "Terrasse",
  "Family rooms": "Chambres familiales",
  "Kids' club": "Club enfants",
  Golf: "Golf",
  Tennis: "Tennis",
  Parking: "Parking",
};

/** A stay's page and an estate's page, rendered on the server. */
export const STAY_TEXT = bilingual(
  {
    home: "Home",
    collection: "The Collection",
    about: (kind: "hotel" | "dar" | "home") => `About the ${kind === "hotel" ? "hotel" : kind === "dar" ? "house" : "residence"}`,
    guide: "The HighTunis guide",
    bestFor: "Best for:",
    goodToKnow: "Good to know",
    faqs: "FAQs",
    highlights: "Highlights",
    allFacilities: (n: number) => `All facilities (${n})`,
    /** "Check-in from 15:00, check-out until 12:00". */
    times: (checkin: string | null | undefined, checkout: string | null | undefined) =>
      [checkin ? `Check-in from ${checkin}` : "", checkout ? `check-out until ${checkout}` : ""]
        .filter(Boolean)
        .join(", ")
        .replace(/^check-out/, "Check-out"),
    onRequestNote:
      "Private residences are arranged by our concierge: we confirm availability and the rate for your dates, and arrange transfers if you need them. More in ",
    liveNote:
      "Prices are live from our booking partner and change with availability. Book online in a few steps, or ask our concierge to arrange the stay, transfers included. More in ",
    theCollection: "the collection",
    // Our own estates.
    architecture: "The Architecture",
    amenities: "Amenities",
    estateNote: ["Every stay in", "the collection", "is arranged through our concierge. If you represent a property and want it presented this way, that is what the", "agency division", " does."],
  },
  {
    home: "Accueil",
    collection: "La Collection",
    about: (kind: "hotel" | "dar" | "home") => (kind === "hotel" ? "À propos de l'hôtel" : kind === "dar" ? "À propos de la maison" : "À propos de la résidence"),
    guide: "Le guide HighTunis",
    bestFor: "Idéal pour :",
    goodToKnow: "Bon à savoir",
    faqs: "Questions fréquentes",
    highlights: "Points forts",
    allFacilities: (n: number) => `Tous les équipements (${n})`,
    /** "Arrivée à partir de 15h00, départ jusqu'à 12h00". */
    times: (checkin: string | null | undefined, checkout: string | null | undefined) => {
      const h = (t: string) => t.replace(":", "h");
      return [checkin ? `Arrivée à partir de ${h(checkin)}` : "", checkout ? `départ jusqu'à ${h(checkout)}` : ""]
        .filter(Boolean)
        .join(", ")
        .replace(/^départ/, "Départ");
    },
    onRequestNote:
      "Les résidences privées sont organisées par notre conciergerie : nous confirmons la disponibilité et le tarif pour vos dates, et organisons les transferts si besoin. Plus de choix dans ",
    liveNote:
      "Les prix viennent en direct de notre partenaire de réservation et varient selon les disponibilités. Réservez en ligne en quelques étapes, ou demandez à notre conciergerie d'organiser le séjour, transferts compris. Plus de choix dans ",
    theCollection: "la collection",
    architecture: "L'architecture",
    amenities: "Équipements",
    estateNote: ["Chaque séjour de", "la collection", "s'organise avec notre conciergerie. Vous représentez un établissement et souhaitez qu'il soit présenté ainsi ? C'est le métier de", "notre agence", "."],
  },
);

/**
 * The consent line beside the checkbox, in pieces around the Privacy Policy
 * link. Put back together it is exactly the text stored with the enquiry
 * (lib/consent.ts), which text.test.ts checks.
 */
export const CONSENT_TEXT = bilingual(
  {
    lead: CONTACT_CONSENT_TEXT.replace(" and I have read the Privacy Policy.", ""),
    and: "and I have read the",
    link: "Privacy Policy",
    after: ".",
  },
  {
    lead: CONTACT_CONSENT_TEXT_FR.replace(" et j'ai lu la Politique de confidentialité (en anglais).", ""),
    and: "et j'ai lu la",
    link: "Politique de confidentialité",
    // The legal pages are in English only.
    after: " (en anglais).",
  },
);

/** The fields and errors the stay forms share. */
export const FORM_TEXT = bilingual(
  {
    fullName: "Full Name",
    yourName: "Your name",
    email: "Email",
    phone: "Phone",
    messageOptional: "Message (optional)",
    checkIn: "Check-in",
    checkOut: "Check-out",
    errors: {
      checkIn: "Select a check-in date",
      checkOut: "Select a check-out date",
      checkOutAfter: "Check-out must be after check-in",
      name: "Please enter your name",
      email: "Please enter a valid email",
      phone: "Please enter a valid phone number",
      consent: "Please confirm you are happy for us to contact you",
      generic: "Something went wrong. Please try again.",
    },
    sending: "Sending your request",
  },
  {
    fullName: "Nom complet",
    yourName: "Votre nom",
    email: "E-mail",
    phone: "Téléphone",
    messageOptional: "Message (facultatif)",
    checkIn: "Arrivée",
    checkOut: "Départ",
    errors: {
      checkIn: "Choisissez une date d'arrivée",
      checkOut: "Choisissez une date de départ",
      checkOutAfter: "Le départ doit être après l'arrivée",
      name: "Veuillez indiquer votre nom",
      email: "Veuillez indiquer un e-mail valide",
      phone: "Veuillez indiquer un numéro de téléphone valide",
      consent: "Veuillez confirmer que nous pouvons vous contacter",
      generic: "Une erreur est survenue. Veuillez réessayer.",
    },
    sending: "Envoi de votre demande",
  },
);

/** A stay's booking panel (HotelBooking). */
export const BOOKING_TEXT = bilingual(
  {
    yourStay: "Your stay",
    adults: "Adults",
    children: "Children",
    childAge: (i: number) => `Child ${i} age`,
    priceOnRequest: "Price on request",
    onRequestNote:
      "Private residences are booked through our concierge. Send your dates and HighTunis confirms availability and the rate by email.",
    checking: "Checking live prices",
    pickDates: "Pick your dates to see live prices.",
    unavailable: "Live prices are unavailable right now.",
    noRooms: "No rooms online for these dates. Try other dates, or ask our concierge.",
    nightsFrom: (n: number) => `${n} ${n === 1 ? "night" : "nights"} from`,
    perNight: (price: string) => `${price} / night`,
    freeCancelUntil: (date: string) => `Free cancellation until ${date}`,
    refundable: "Refundable",
    nonRefundable: "Non-refundable",
    freeCancelFrom: (price: string) => `Free cancellation from ${price}`,
    localTaxes: (price: string) => `Plus ${price} local taxes, paid at the hotel.`,
    book: "Book now",
    opensPartner: "(opens our booking partner in a new tab)",
    ask: "Ask the concierge",
    closeRequest: "Close the request",
    askAbout: (name: string) => `Ask the concierge about ${name}`,
    askNote: "We'll check the best rate for your dates and arrange the stay, with transfers if you need them. HighTunis replies directly.",
    messagePlaceholder: "Room wishes, arrival time, transfers...",
    send: "Send the request",
  },
  {
    yourStay: "Votre séjour",
    adults: "Adultes",
    children: "Enfants",
    childAge: (i: number) => `Âge de l'enfant ${i}`,
    priceOnRequest: "Prix sur demande",
    onRequestNote:
      "Les résidences privées se réservent via notre conciergerie. Envoyez vos dates : HighTunis vous confirme la disponibilité et le tarif par e-mail.",
    checking: "Recherche des prix en direct",
    pickDates: "Choisissez vos dates pour voir les prix en direct.",
    unavailable: "Les prix en direct sont indisponibles pour le moment.",
    noRooms: "Aucune chambre en ligne pour ces dates. Essayez d'autres dates, ou demandez à notre conciergerie.",
    nightsFrom: (n: number) => `${n} ${plural(n, "nuit", "nuits")} à partir de`,
    perNight: (price: string) => `${price} / nuit`,
    freeCancelUntil: (date: string) => `Annulation gratuite jusqu'au ${date}`,
    refundable: "Remboursable",
    nonRefundable: "Non remboursable",
    freeCancelFrom: (price: string) => `Annulation gratuite à partir de ${price}`,
    localTaxes: (price: string) => `Plus ${price} de taxes locales, à régler sur place.`,
    book: "Réserver",
    opensPartner: "(ouvre notre partenaire de réservation dans un nouvel onglet)",
    ask: "Demander à la conciergerie",
    closeRequest: "Fermer la demande",
    askAbout: (name: string) => `Demander à la conciergerie au sujet de ${name}`,
    askNote: "Nous cherchons le meilleur tarif pour vos dates et organisons le séjour, transferts compris si besoin. HighTunis vous répond directement.",
    messagePlaceholder: "Souhaits de chambre, heure d'arrivée, transferts...",
    send: "Envoyer la demande",
  },
);

/** The request form on our own estates' pages (BookingForm). */
export const ESTATE_FORM_TEXT = bilingual(
  {
    heading: "Reserve Space",
    requestAt: (name: string) => `Request a stay at ${name}`,
    messagePlaceholder: "Special requests, arrival time...",
    unavailableNights: "Those dates include unavailable nights",
    submit: "Request this stay",
  },
  {
    heading: "Réserver",
    requestAt: (name: string) => `Demander un séjour à ${name}`,
    messagePlaceholder: "Demandes particulières, heure d'arrivée...",
    unavailableNights: "Ces dates comprennent des nuits indisponibles",
    submit: "Demander ce séjour",
  },
);

/** The photo gallery on stay and estate pages. */
export const GALLERY_TEXT = bilingual(
  {
    hint: (i: string, n: string) => `Drag or use the arrows — ${i} of ${n}`,
    previous: "Previous photo",
    next: "Next photo",
    photo: (name: string, i: number) => `${name}: photo ${i}`,
  },
  {
    hint: (i: string, n: string) => `Faites glisser ou utilisez les flèches — ${i} sur ${n}`,
    previous: "Photo précédente",
    next: "Photo suivante",
    photo: (name: string, i: number) => `${name} : photo ${i}`,
  },
);

/** The date picker. */
export const DATE_TEXT = bilingual(
  {
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    /** "05 Jun 2026". */
    short: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    weekdays: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
    select: "Select date",
    calendar: (label: string) => `${label} calendar`,
    previousMonth: "Previous month",
    nextMonth: "Next month",
  },
  {
    months: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
    /** "05 juin 2026". */
    short: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
    weekdays: ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"],
    select: "Choisir une date",
    calendar: (label: string) => `Calendrier : ${label}`,
    previousMonth: "Mois précédent",
    nextMonth: "Mois suivant",
  },
);
