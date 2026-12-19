import type { Metadata } from "next";
import ThankYouView, { thankYouMetadata } from "@/app/(site)/thank-you/ThankYouView";

export const metadata: Metadata = thankYouMetadata("fr");

export default function FrenchThankYouPage() {
  return <ThankYouView locale="fr" />;
}
