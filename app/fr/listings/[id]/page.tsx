import type { Metadata } from "next";
import StayView, { stayMetadata, stayStaticParams } from "@/app/(site)/listings/[id]/StayView";

export const revalidate = 3600;

export async function generateStaticParams() {
  return stayStaticParams();
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return stayMetadata(id, "fr");
}

export default async function FrenchListingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StayView id={id} locale="fr" />;
}
