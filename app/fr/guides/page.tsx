import type { Metadata } from "next";
import GuidesView, { guidesMetadata } from "@/app/(site)/guides/GuidesView";

export const revalidate = 3600;

export const metadata: Metadata = guidesMetadata("fr");

export default function FrenchGuidesPage() {
  return <GuidesView locale="fr" />;
}
