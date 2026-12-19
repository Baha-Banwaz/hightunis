import type { Metadata } from "next";
import ServicesView, { servicesMetadata } from "./ServicesView";

export const revalidate = 3600;

export const metadata: Metadata = servicesMetadata("en");

export default function ServicesPage() {
  return <ServicesView locale="en" />;
}
