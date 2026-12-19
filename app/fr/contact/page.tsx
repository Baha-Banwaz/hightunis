import type { Metadata } from "next";
import ContactView, { contactMetadata } from "@/app/(site)/contact/ContactView";

export const metadata: Metadata = contactMetadata("fr");

export default function FrenchContactPage() {
  return <ContactView locale="fr" />;
}
