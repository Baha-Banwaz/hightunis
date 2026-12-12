import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/app/components/Breadcrumbs";
import { JsonLd, breadcrumbSchema } from "@/lib/structured-data";
import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { logQueryError } from "@/lib/query-log";
import { brandSafe } from "@/app/components/Brand";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Agency Services",
  description:
    
    "The HighTunis agency division: digital curation, influencer placement and brand identity, built for Tunisia's hotels, restaurants and private estates.",
};

const TRAIL = [{ name: "Home", href: "/" }, { name: "Agency", href: "/services" }];

/** Each service's photograph, by its title (as in the services table, any case). */
const SERVICE_IMAGES: Record<string, string> = {
  "social media management": "/agency/social-media.jpg",
  "content production": "/agency/content-production.jpg",
  "website design": "/agency/website-design.jpg",
  "brand strategy": "/agency/brand-strategy.jpg",
  "digital advertising": "/agency/digital-advertising.jpg",
  "influencer partnerships": "/agency/influencer-partnerships.jpg",
};
/** For a service added later without a photo of its own. */
const FALLBACK_IMAGES = Object.values(SERVICE_IMAGES);

export default async function ServicesPage() {
  const { data: rawServices, error } = await supabase
    .from("services")
    .select("id, title, description, icon, image_url")
    .eq("published", true)
    .order("order", { ascending: true });

  logQueryError("services", error);

  const services = rawServices || [];

  // A photograph per service until the admin uploads one of the actual work
  // (a service's own image_url always wins). Unsplash photos (free licence),
  // served from /public rather than hotlinked: an external URL can be deleted
  // without warning, as two of the old hotlinked ones were.
  const imageFor = (title: string, idx: number) =>
    SERVICE_IMAGES[title.trim().toLowerCase()] ?? FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length];

  return (
    <div className="bg-white min-h-screen pt-32 pb-24 text-black">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-12">
        <div className="mb-24 border-b-2 border-black pb-8">
        <JsonLd data={breadcrumbSchema(TRAIL)} />
        <Breadcrumbs trail={TRAIL} tone="dark" />
           <h1 className="text-7xl md:text-[10vw] font-black uppercase tracking-tighter leading-none mb-4">
             Agency Div.
           </h1>
           <p className="text-xl md:text-3xl font-medium max-w-3xl tracking-tight">
             Bespoke strategy and digital architecture for hospitality pioneers.
           </p>
           <p className="text-base font-medium max-w-2xl tracking-tight text-black/60 mt-6">
             The same standard applied to{" "}
             <Link href="/listings" className="text-black border-b border-black hover:opacity-50 transition-opacity">
               the properties we represent
             </Link>
             , and the reason{" "}
             <Link href="/about" className="text-black border-b border-black hover:opacity-50 transition-opacity">
               the company exists
             </Link>
             .
           </p>
        </div>

        <div className="flex flex-col gap-32">
           {services.length === 0 ? (
             <div className="text-2xl font-bold uppercase tracking-widest text-black/30">No services available</div>
           ) : (
             services.map((service: any, idx: number) => (
             <div key={service.id} className={`flex flex-col ${idx % 2 === 1 ? 'md:flex-row-reverse' : 'md:flex-row'} items-center gap-12 md:gap-24`}>
                <div className="w-full md:w-1/2 relative h-[50vh] md:h-[70vh] bg-stone">
                  <Image
                    src={service.image_url || imageFor(service.title ?? "", idx)}
                    alt={service.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-cover"
                  />
                  <div className="absolute top-0 left-0 bg-black text-white px-6 py-4 text-3xl font-black">
                    {String(idx + 1).padStart(2, '0')}
                  </div>
                </div>

                <div className="w-full md:w-1/2">
                  <h2 className="text-5xl md:text-7xl font-black uppercase tracking-tighter mb-8">{brandSafe(service.title)}</h2>
                  <p className="text-2xl md:text-3xl font-medium tracking-tight leading-[1.4] mb-12">
                    {brandSafe(service.description ?? "")}
                  </p>
                  {/*
                    Was a <button> with no handler, rendered once per service,
                    so every block on this page had a dead CTA and the page had
                    no working conversion path at all.

                    The service name rides along in the query string and the
                    contact form prefills the subject from it, so an enquiry
                    says which service it is about instead of arriving blank.
                  */}
                  <Link
                    href={`/contact?subject=${encodeURIComponent(service.title)}`}
                    className="inline-flex items-center gap-4 text-[10px] font-bold uppercase tracking-[3px] border-b-2 border-black pb-2 hover:opacity-50 transition-opacity"
                  >
                    Inquire about {brandSafe(service.title)} <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                </div>
             </div>
             ))
           )}
        </div>
      </div>
    </div>
  );
}
