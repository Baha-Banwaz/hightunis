import type { Metadata } from "next";
import ThankYouView, { thankYouMetadata } from "./ThankYouView";

export const metadata: Metadata = thankYouMetadata("en");

export default function ThankYouPage() {
  return <ThankYouView locale="en" />;
}
