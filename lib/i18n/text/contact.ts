// The contact page (/contact, /fr/contact), its form, and the confirmation
// page every enquiry form lands on (/thank-you, /fr/merci). English is
// exactly what these pages said before the French site.

import { bilingual } from "../text.ts";

export const CONTACT_TEXT = bilingual(
  {
    title: "Inquire",
    description:
      "Reach the HighTunis concierge for private bookings, or the agency team for partnerships and press. Send a request and we will reply to arrange the details.",
    crumb: "Inquire",
    heading: "INQUIRE",
    concierge: "Concierge Services",
    methods: {
      bookings: "Private Bookings",
      partners: "Agency & Partnerships",
      press: "Press Inquiries",
    },
    findUs: "Find Us",
    directions: "Get directions on Google Maps",
    newTab: " (opens in a new tab)",
    byPhone: "By Phone",
    form: "Direct Inquiry",
    og: {
      alt: "Inquire | HighTunis",
      eyebrow: "Concierge",
      title: "Inquire",
      subtitle: "Private bookings, agency partnerships and press. Send a request and we will reply.",
    },
  },
  {
    title: "Nous contacter",
    description:
      "Écrivez à la conciergerie HighTunis pour une réservation privée, ou à l'agence pour un partenariat ou la presse. Envoyez votre demande, nous vous répondrons.",
    crumb: "Contact",
    heading: "CONTACT",
    concierge: "Services de conciergerie",
    methods: {
      bookings: "Réservations privées",
      partners: "Agence et partenariats",
      press: "Presse",
    },
    findUs: "Nous trouver",
    directions: "Itinéraire sur Google Maps",
    newTab: " (s'ouvre dans un nouvel onglet)",
    byPhone: "Par téléphone",
    form: "Demande directe",
    og: {
      alt: "Nous contacter | HighTunis",
      eyebrow: "Conciergerie",
      title: "Contact",
      subtitle: "Réservations privées, partenariats avec l'agence et presse. Envoyez votre demande, nous vous répondrons.",
    },
  },
);

/** The contact form's fields, placeholders and errors. */
export const CONTACT_FORM_TEXT = bilingual(
  {
    name: "Full name",
    namePlaceholder: "YOUR NAME",
    email: "Email address",
    emailPlaceholder: "NAME@EMAIL.COM",
    type: "What is this about",
    typePlaceholder: "A STAY, A PARTNERSHIP, PRESS",
    message: "Your message",
    messagePlaceholder: "DATES, GUESTS, WHAT YOU ARE LOOKING FOR",
    errors: {
      name: "Please enter your name",
      email: "Please enter a valid email address",
      type: "Please tell us what this is about",
      message: "Please write your message",
      consent: "Please confirm you are happy for us to contact you",
    },
    failed: "We could not send your inquiry. Please try again.",
    sending: "Sending your request",
    send: "Send my request",
  },
  {
    name: "Nom complet",
    namePlaceholder: "VOTRE NOM",
    email: "Adresse e-mail",
    emailPlaceholder: "NOM@EMAIL.COM",
    type: "L'objet de votre demande",
    typePlaceholder: "SÉJOUR, PARTENARIAT, PRESSE",
    message: "Votre message",
    messagePlaceholder: "DATES, VOYAGEURS, CE QUE VOUS RECHERCHEZ",
    errors: {
      name: "Veuillez indiquer votre nom",
      email: "Veuillez indiquer une adresse e-mail valide",
      type: "Veuillez préciser l'objet de votre demande",
      message: "Veuillez écrire votre message",
      consent: "Veuillez confirmer que nous pouvons vous contacter",
    },
    failed: "Nous n'avons pas pu envoyer votre demande. Veuillez réessayer.",
    sending: "Envoi de votre demande",
    send: "Envoyer ma demande",
  },
);

/** The confirmation page. Links are English addresses; the page maps them. */
export const THANK_YOU_TEXT = bilingual(
  {
    title: "Request received",
    description:
      "Your request has reached the HighTunis concierge. What happens next, how long it takes, and where to look while you wait.",
    contactCrumb: "Inquire",
    crumb: "Request received",
    eyebrow: "Request received",
    heading: "Thank You",
    lead:
      "Your request is with the concierge. A person reads every one, so the reply comes from someone who can actually answer it rather than an automated acknowledgement.",
    nextTitle: "What happens next",
    nextBody:
      "We reply by email to confirm availability and the details of your stay. Nothing is booked and no payment is taken until you have that confirmation in writing.",
    urgent: "If it is urgent, write directly to",
    waitTitle: "While you wait",
    destinations: [
      { href: "/listings", label: "The Collection", note: "The rest of what we represent, from Sidi Bou Said to Bizerte." },
      { href: "/blog", label: "Journal", note: "Notes on the places and how to get the most from them." },
    ],
  },
  {
    title: "Demande reçue",
    description:
      "Votre demande est bien arrivée à la conciergerie HighTunis. Ce qui se passe ensuite, en combien de temps, et où regarder en attendant.",
    contactCrumb: "Contact",
    crumb: "Demande reçue",
    eyebrow: "Demande reçue",
    heading: "Merci",
    lead:
      "Votre demande est entre les mains de la conciergerie. Chaque demande est lue par une personne : la réponse vient de quelqu'un qui peut vraiment y répondre, pas d'un accusé de réception automatique.",
    nextTitle: "La suite",
    nextBody:
      "Nous vous répondons par e-mail pour confirmer la disponibilité et les détails de votre séjour. Rien n'est réservé et aucun paiement n'est demandé tant que vous n'avez pas cette confirmation par écrit.",
    urgent: "En cas d'urgence, écrivez directement à",
    waitTitle: "En attendant",
    destinations: [
      { href: "/listings", label: "La Collection", note: "Tout ce que nous représentons, de Sidi Bou Saïd à Bizerte." },
      { href: "/blog", label: "Journal", note: "Nos notes sur ces lieux et comment en profiter au mieux (en anglais)." },
    ],
  },
);
