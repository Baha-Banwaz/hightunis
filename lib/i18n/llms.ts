// The "En français" section of llms.txt: the French pages, in French, so an
// assistant answering in French can point to them. The journal and the legal
// pages have no French version and are not listed here.

/** A guide with its French text: its French heading, description and address. */
export type FrenchGuideLink = { heading: string; description: string; path: string };

export function frenchSection(siteUrl: string, guides: readonly FrenchGuideLink[]): string[] {
  const lines = [
    "## En français",
    "The main pages also exist in French, under /fr. Each French page names its English page (hreflang), and the reverse.",
    `- [Accueil](${siteUrl}/fr) : la collection en un coup d'œil et la division agence.`,
    `- [La Collection](${siteUrl}/fr/listings) : chaque hôtel, dar, villa et domaine, par région et par type de séjour.`,
    `- [Agence](${siteUrl}/fr/services) : curation digitale, placement d'influenceurs et identité de marque.`,
    `- [Guides](${siteUrl}/fr/guides) : où loger, quartier par quartier.`,
    `- [À propos](${siteUrl}/fr/a-propos) : pourquoi l'entreprise existe, et qui est derrière.`,
    `- [Contact](${siteUrl}/fr/contact) : conciergerie, partenariats et presse.`,
  ];
  for (const g of guides) lines.push(`- [${g.heading}](${siteUrl}${g.path}) : ${g.description}`);
  lines.push(
    `- Every stay has its French page at ${siteUrl}/fr/listings/<the same slug as its English page>.`,
    "- The journal and the legal pages are in English only.",
  );
  return lines;
}
