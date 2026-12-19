// The words around every page: the root metadata, the navigation, the
// footer, the language switcher, the 404 and error pages, and the business
// as structured data describes it.

import { bilingual } from "../text.ts";
import { SITE_CONFIG } from "../../site-config.ts";

export const SITE_TEXT = bilingual(
  {
    // English: the brand facts in lib/site-config.ts, word for word.
    tagline: SITE_CONFIG.tagline as string,
    description: SITE_CONFIG.description as string,
    shareImageAlt: `${SITE_CONFIG.name}: the view over Sidi Bou Said`,
    summary: SITE_CONFIG.summary as string,
    country: "Tunisia",
    home: "Home",
    breadcrumb: "Breadcrumb",
    skipToContent: "Skip to content",
  },
  {
    tagline: "Le luxe en Tunisie",
    description: "Séjours d'exception, expériences choisies, moments inoubliables.",
    shareImageAlt: "HighTunis : la vue sur Sidi Bou Saïd",
    // Also the French About page's description, so it is kept within 160 characters.
    summary:
      "HighTunis, conciergerie de voyage de luxe fondée en 2022 et basée à Mahdia, sélectionne et réserve hôtels de charme, dars et villas privées partout en Tunisie.",
    country: "Tunisie",
    home: "Accueil",
    breadcrumb: "Fil d'Ariane",
    skipToContent: "Aller au contenu",
  },
);

/** The main links, in the order the navbar shows them; the footer shares them. */
export const NAV_TEXT = bilingual(
  {
    links: [
      { name: "Estates", href: "/listings" },
      { name: "Agency", href: "/services" },
      { name: "Journal", href: "/blog" },
      { name: "Guides", href: "/guides" },
      { name: "About", href: "/about" },
      { name: "Concierge", href: "/contact" },
    ],
    menu: "Menu",
    close: "Close",
    openMenu: "Open the navigation menu",
    closeMenu: "Close the navigation menu",
    established: "Est.",
    logoAlt: "HighTunis",
  },
  {
    links: [
      { name: "Séjours", href: "/listings" },
      { name: "Agence", href: "/services" },
      { name: "Journal", href: "/blog" },
      { name: "Guides", href: "/guides" },
      { name: "À propos", href: "/about" },
      { name: "Conciergerie", href: "/contact" },
    ],
    menu: "Menu",
    close: "Fermer",
    openMenu: "Ouvrir le menu de navigation",
    closeMenu: "Fermer le menu de navigation",
    established: "Depuis",
    logoAlt: "HighTunis",
  },
);

export const FOOTER_TEXT = bilingual(
  {
    headquarters: "Headquarters",
    directory: "Directory",
    directoryLinks: [
      { name: "Estates", href: "/listings" },
      { name: "Agency", href: "/services" },
      { name: "Journal", href: "/blog" },
      { name: "Guides", href: "/guides" },
      { name: "About", href: "/about" },
      { name: "Contact", href: "/contact" },
    ],
    legal: "Legal",
    legalLinks: [
      { name: "Privacy", href: "/privacy" },
      { name: "Terms", href: "/terms" },
      { name: "Cookies", href: "/cookies" },
    ],
    social: "Social",
    rights: "All Rights Reserved.",
    language: "Language",
  },
  {
    headquarters: "Siège",
    directory: "Navigation",
    directoryLinks: [
      { name: "Séjours", href: "/listings" },
      { name: "Agence", href: "/services" },
      { name: "Journal", href: "/blog" },
      { name: "Guides", href: "/guides" },
      { name: "À propos", href: "/about" },
      { name: "Contact", href: "/contact" },
    ],
    legal: "Informations légales",
    legalLinks: [
      { name: "Confidentialité", href: "/privacy" },
      { name: "Conditions", href: "/terms" },
      { name: "Cookies", href: "/cookies" },
    ],
    social: "Réseaux",
    rights: "Tous droits réservés.",
    language: "Langue",
  },
);

/** The EN | FR switcher. `title` is said by screen readers and shown on hover. */
export const SWITCHER_TEXT = {
  en: { label: "EN", title: "Read this page in English", lang: "en" },
  fr: { label: "FR", title: "Lire cette page en français", lang: "fr" },
} as const;

export const NOT_FOUND_TEXT = bilingual(
  {
    title: "Page not found",
    description: "That page does not exist. Links to the collection, the agency division and the concierge.",
    eyebrow: "Error 404",
    heading: "Not Found",
    body: "That address does not exist, or the page behind it has moved. Everything below is still where it should be.",
    destinations: [
      { href: "/listings", label: "The Collection", note: "Every villa, hotel, yacht and restaurant we represent." },
      { href: "/services", label: "Agency", note: "Digital curation and brand identity for hospitality." },
      { href: "/blog", label: "Journal", note: "Guides and notes on Tunisia's luxury scene." },
      { href: "/contact", label: "Concierge", note: "Tell us what you are looking for." },
    ],
    back: "Back to the home page",
  },
  {
    title: "Page introuvable",
    description: "Cette page n'existe pas. Liens vers la collection, l'agence et la conciergerie.",
    eyebrow: "Erreur 404",
    heading: "Introuvable",
    body: "Cette adresse n'existe pas, ou la page a été déplacée. Tout ce qui suit est toujours à sa place.",
    destinations: [
      { href: "/listings", label: "La Collection", note: "Chaque villa, hôtel, yacht et restaurant que nous représentons." },
      { href: "/services", label: "Agence", note: "Curation digitale et identité de marque pour l'hôtellerie." },
      { href: "/blog", label: "Journal", note: "Guides et notes sur le luxe en Tunisie (en anglais)." },
      { href: "/contact", label: "Conciergerie", note: "Dites-nous ce que vous recherchez." },
    ],
    back: "Retour à l'accueil",
  },
);

export const ERROR_TEXT = bilingual(
  {
    eyebrow: "Error 500",
    heading: "Something Broke",
    body: "This one is on us, not on you. The page failed to load. Trying again often works, because most of these are momentary.",
    reference: "Reference",
    reload: "Reload this page",
    home: "Go to the home page",
    concierge: "Tell the concierge",
  },
  {
    eyebrow: "Erreur 500",
    heading: "Un problème est survenu",
    body: "L'erreur vient de nous, pas de vous. La page n'a pas pu se charger. Réessayer suffit souvent, car la plupart de ces erreurs sont passagères.",
    reference: "Référence",
    reload: "Recharger la page",
    home: "Aller à l'accueil",
    concierge: "Prévenir la conciergerie",
  },
);

/** The bar at the bottom of the screen on phones. */
export const STICKY_CTA_TEXT = bilingual(
  { plan: "✦ Plan your trip", hide: "Hide this bar" },
  { plan: "✦ Planifier votre voyage", hide: "Masquer cette barre" },
);
