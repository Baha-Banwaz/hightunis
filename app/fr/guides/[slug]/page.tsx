import type { Metadata } from "next";
import GuideView, { guideMetadata, guideStaticParams } from "@/app/(site)/guides/[slug]/GuideView";

export const revalidate = 3600;

export async function generateStaticParams() {
  return guideStaticParams("fr");
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return guideMetadata(slug, "fr");
}

export default async function FrenchGuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <GuideView slug={slug} locale="fr" />;
}
