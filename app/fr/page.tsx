import type { Metadata } from "next";
import HomeView, { homeMetadata } from "@/app/(site)/HomeView";

export const metadata: Metadata = homeMetadata("fr");

export const revalidate = 3600;

export default function FrenchHome() {
  return <HomeView locale="fr" />;
}
