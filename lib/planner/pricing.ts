// Pure pricing for the two sources HighTunis owns: partner stays and
// transfers. Kept apart from the Supabase queries so it can be tested.

import type { PartnerStayItem, TransferItem } from "./ledger.ts";
import { nightsBetween, roundEur } from "./geo.ts";

export type PartnerStayRow = {
  id: string;
  name: string;
  type: string;
  description: string | null;
  photos: unknown;
  price_per_night_eur: number | string;
  max_guests: number;
};

export function partnerStayItems(
  rows: PartnerStayRow[],
  destinationSlug: string,
  checkin: string,
  checkout: string,
  guests: number,
): PartnerStayItem[] {
  const nights = nightsBetween(checkin, checkout);
  if (!(nights > 0)) return [];
  return rows
    .filter((r) => r.max_guests >= guests)
    .map((r) => {
      const nightly = Number(r.price_per_night_eur);
      const photos = Array.isArray(r.photos) ? r.photos : [];
      const photo = photos.find((p): p is string => typeof p === "string" && /^https:\/\//.test(p)) ?? null;
      return {
        kind: "partner_stay" as const,
        ref: `stay:${r.id}`,
        name: r.name,
        destination: destinationSlug,
        type: r.type,
        // Trimmed: the model needs the gist, not the brochure.
        description: r.description ? r.description.slice(0, 400) : null,
        photo,
        maxGuests: r.max_guests,
        pricePerNightEur: roundEur(nightly),
        checkin,
        checkout,
        nights,
        totalEur: roundEur(nightly * nights),
      };
    })
    .filter((s) => Number.isFinite(s.totalEur) && s.totalEur > 0)
    .sort((a, b) => a.totalEur - b.totalEur);
}

export type TransferRow = {
  id: string;
  vehicle: string;
  max_guests: number;
  price_eur: number | string;
  duration_minutes: number | null;
  is_placeholder: boolean;
};

/**
 * The cheapest way to move the whole party: one vehicle that fits everyone,
 * or as many of the largest vehicle as it takes.
 */
export function quoteTransfer(
  rows: TransferRow[],
  from: string,
  to: string,
  guests: number,
): TransferItem | null {
  if (rows.length === 0 || guests < 1) return null;
  const options = rows.map((r) => {
    const vehicles = Math.ceil(guests / r.max_guests);
    return { r, vehicles, total: Number(r.price_eur) * vehicles };
  });
  options.sort((a, b) => a.total - b.total || a.vehicles - b.vehicles);
  const best = options[0]!;
  return {
    kind: "transfer",
    ref: `transfer:${best.r.id}:${best.vehicles}`,
    from,
    to,
    vehicle: best.r.vehicle,
    vehicles: best.vehicles,
    guests,
    // A placeholder row's price is not decided yet: it only picks the
    // vehicle mix above and is never shown. null means "price on request".
    totalEur: best.r.is_placeholder ? null : roundEur(best.total),
    durationMinutes: best.r.duration_minutes,
  };
}
