import type { Metadata } from "next";
import { NotFoundView } from "@/app/_shell/NotFoundView";
import { NOT_FOUND_TEXT } from "@/lib/i18n/text/shell";

// A French address that is not a page (app/fr/[...rest]) or a French page
// whose content is missing (notFound() in a /fr page).
export const metadata: Metadata = {
  title: NOT_FOUND_TEXT.fr.title,
  description: NOT_FOUND_TEXT.fr.description,
};

export default function FrenchNotFound() {
  return <NotFoundView locale="fr" />;
}
