import Link from "next/link";
import HoverGallery from "./HoverGallery";
import { RATING_LABELS } from "@/lib/hotels/labels";
import type { StayCardItem } from "@/lib/hotels/queries";
import { localePath, type Locale } from "@/lib/i18n/locales";

/**
 * A small card for a stay named in a guide: photo, name, place and the guest
 * score, linking to the stay's page. The listing card's look at a third of
 * its size; the price stays on the stay's page.
 */
export default function StayMiniCard({ stay, locale = "en" }: { stay: StayCardItem; locale?: Locale }) {
  return (
    <Link href={localePath(locale, `/listings/${stay.slug}`)} className="group flex flex-col">
      <HoverGallery
        images={stay.images}
        alt={stay.name}
        // Two across on a phone, four in the guide's column on a wide screen.
        sizes="(max-width: 768px) 50vw, 220px"
        className="mb-3"
      />
      <span className="text-sm font-black uppercase tracking-tight leading-tight text-black group-hover:text-black/50 transition-colors">
        {stay.name}
      </span>
      <span className="text-[10px] font-bold uppercase tracking-[2px] text-black/60 mt-1">{stay.place}</span>
      {stay.rating && (
        <span className="text-xs font-bold tracking-widest text-black mt-1">
          <span className="sr-only">{`${RATING_LABELS[locale]}${locale === "fr" ? " " : ""}: `}</span>
          {stay.rating}
        </span>
      )}
    </Link>
  );
}
