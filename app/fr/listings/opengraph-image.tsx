import { ogCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";
import { LISTINGS_TEXT } from "@/lib/i18n/text/stay";

const text = LISTINGS_TEXT.fr.og;

export const alt = text.alt;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
  return ogCard({ eyebrow: text.eyebrow, title: text.title, subtitle: text.subtitle });
}
