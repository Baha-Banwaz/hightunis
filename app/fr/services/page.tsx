import type { Metadata } from "next";
import ServicesView, { servicesMetadata } from "@/app/(site)/services/ServicesView";

export const revalidate = 3600;

export const metadata: Metadata = servicesMetadata("fr");

export default function FrenchServicesPage() {
  return <ServicesView locale="fr" />;
}
