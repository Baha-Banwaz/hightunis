import type { Metadata } from "next";
import GuideView, { guideMetadata, guideStaticParams } from "./GuideView";

export const revalidate = 3600;

export async function generateStaticParams() {
  return guideStaticParams("en");
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return guideMetadata(slug, "en");
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <GuideView slug={slug} locale="en" />;
}
