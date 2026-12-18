import type { Metadata } from "next";
import AboutView, { aboutMetadata } from "./AboutView";

export const revalidate = 3600;

export const metadata: Metadata = aboutMetadata("en");

export default function AboutPage() {
  return <AboutView locale="en" />;
}
