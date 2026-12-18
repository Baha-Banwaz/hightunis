import type { Metadata } from "next";
import AboutView, { aboutMetadata } from "@/app/(site)/about/AboutView";

export const revalidate = 3600;

export const metadata: Metadata = aboutMetadata("fr");

export default function FrenchAboutPage() {
  return <AboutView locale="fr" />;
}
