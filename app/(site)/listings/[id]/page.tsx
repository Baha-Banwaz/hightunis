import type { Metadata } from "next";
import StayView, { stayMetadata, stayStaticParams } from "./StayView";

export const revalidate = 3600;

export async function generateStaticParams() {
  return stayStaticParams();
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return stayMetadata(id, "en");
}

export default async function ListingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StayView id={id} locale="en" />;
}
