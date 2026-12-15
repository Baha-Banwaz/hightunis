import Link from "next/link";
import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { brandSafe } from "@/app/components/Brand";
import { JsonLd, breadcrumbSchema } from "@/lib/structured-data";
import { listGuides } from "@/lib/guides/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Guides",
  description: "Where to stay in Tunisia, area by area: the HighTunis guides to Tunis and Djerba, with the stays we recommend in each.",
};

const TRAIL = [
  { name: "Home", href: "/" },
  { name: "Guides", href: "/guides" },
];

const day = (value: string) =>
  new Date(value.length === 10 ? `${value}T12:00:00Z` : value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export default async function GuidesPage() {
  const guides = await listGuides();

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <JsonLd data={breadcrumbSchema(TRAIL)} />
        <Breadcrumbs trail={TRAIL} tone="dark" />
        <h1 className="text-6xl md:text-9xl font-black tracking-tighter uppercase text-black mb-12 border-b-2 border-black pb-8">
          Guides
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-16">
          {guides.map((guide) => (
            <Link key={guide.slug} href={`/guides/${guide.slug}`} className="group flex flex-col border-t border-black/15 pt-8">
              <span className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-3">
                Guide · <time dateTime={guide.published_at}>{day(guide.published_at)}</time>
              </span>
              <h2 className="text-3xl md:text-4xl font-black tracking-tighter uppercase group-hover:text-black/50 transition-colors mb-4">
                {brandSafe(guide.heading)}
              </h2>
              <p className="text-base font-medium text-black/60 leading-[1.6] mb-6">{brandSafe(guide.meta_description)}</p>
              <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[2px] border-b-2 border-black pb-1 self-start group-hover:opacity-50 transition-opacity">
                Read the guide <ArrowUpRight size={14} aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
