import type { Metadata } from "next";
import ListingsView, { listingsMetadata } from "./ListingsView";

export const revalidate = 3600;

export const metadata: Metadata = listingsMetadata("en");

export default function ListingsPage() {
  return <ListingsView locale="en" />;
}
