import type { Metadata } from "next";
import ContactView, { contactMetadata } from "./ContactView";

export const metadata: Metadata = contactMetadata("en");

export default function ContactPage() {
  return <ContactView locale="en" />;
}
