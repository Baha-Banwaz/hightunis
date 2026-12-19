import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NOT_FOUND_TEXT } from "@/lib/i18n/text/shell";

// Any /fr address that is not one of the French pages: the French 404, inside
// the French layout, rather than the English global one.

// Without its own title the browser keeps the French layout's default (the home
// page title) once the 404 loads; the stay pages do the same for a missing stay.
export const metadata: Metadata = {
  title: NOT_FOUND_TEXT.fr.title,
  description: NOT_FOUND_TEXT.fr.description,
};

export default function FrenchUnknownPage() {
  notFound();
}
