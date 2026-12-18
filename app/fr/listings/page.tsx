import type { Metadata } from "next";
import ListingsView, { listingsMetadata } from "@/app/(site)/listings/ListingsView";

export const revalidate = 3600;

export const metadata: Metadata = listingsMetadata("fr");

export default function FrenchListingsPage() {
  return <ListingsView locale="fr" />;
}
