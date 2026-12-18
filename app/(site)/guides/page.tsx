import type { Metadata } from "next";
import GuidesView, { guidesMetadata } from "./GuidesView";

export const revalidate = 3600;

export const metadata: Metadata = guidesMetadata("en");

export default function GuidesPage() {
  return <GuidesView locale="en" />;
}
