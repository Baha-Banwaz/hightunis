import type { Metadata } from "next";
import HomeView, { homeMetadata } from "./HomeView";

export const metadata: Metadata = homeMetadata("en");

export const revalidate = 3600;

export default function Home() {
  return <HomeView locale="en" />;
}
