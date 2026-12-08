// Supabase reads for the planner tools. Service role only: every planner
// table is closed to the public (see supabase-phase8-ai-planner.sql).

import { supabaseAdmin } from "../supabase-admin.ts";
import type { Destination } from "./types.ts";
import type { PartnerStayItem, TransferItem } from "./ledger.ts";
import { DESTINATION_SEED } from "./destinations-seed.ts";
import { partnerStayItems, quoteTransfer, type PartnerStayRow, type TransferRow } from "./pricing.ts";

type DestinationRow = Destination & { id: string };

let destinationsCache: { rows: DestinationRow[]; at: number } | null = null;
const DESTINATIONS_TTL_MS = 10 * 60 * 1000;
const FALLBACK_TTL_MS = 60 * 1000;

/**
 * Active destinations, cached for ten minutes. Falls back to the seed list
 * when the table cannot be read, so a missing migration degrades the planner
 * (no partner stays, no transfers) rather than breaking hotel search too.
 */
export async function loadDestinations(): Promise<DestinationRow[]> {
  if (destinationsCache && Date.now() - destinationsCache.at < DESTINATIONS_TTL_MS) {
    return destinationsCache.rows;
  }
  // Tools run in parallel; let them share one read.
  destinationsInflight ??= fetchDestinations().finally(() => {
    destinationsInflight = null;
  });
  return destinationsInflight;
}

let destinationsInflight: Promise<DestinationRow[]> | null = null;

async function fetchDestinations(): Promise<DestinationRow[]> {
  const { data, error } = await supabaseAdmin
    .from("destinations")
    .select("id, slug, name, lat, lng, radius_m, viator_destination_id")
    .eq("active", true)
    .order("slug");

  if (error || !data || data.length === 0) {
    if (error) console.error("[planner] destinations unavailable, using the seed list:", error.message);
    // id "" marks seed rows: there is nothing in the database to join to.
    const rows = DESTINATION_SEED.map((d) => ({ ...d, id: "" }));
    // Remember the fallback for a minute, so one guest turn does not ask a
    // database that is down once per tool call.
    destinationsCache = { rows, at: Date.now() - DESTINATIONS_TTL_MS + FALLBACK_TTL_MS };
    return rows;
  }
  const rows = data.map((d) => ({
    ...d,
    lat: Number(d.lat),
    lng: Number(d.lng),
    radius_m: Number(d.radius_m),
  })) as DestinationRow[];
  destinationsCache = { rows, at: Date.now() };
  return rows;
}

export async function searchPartnerStays(
  destination: DestinationRow,
  checkin: string,
  checkout: string,
  guests: number,
): Promise<PartnerStayItem[]> {
  if (!destination.id) throw new Error("partner stays are not set up yet");
  const { data, error } = await supabaseAdmin
    .from("partner_stays")
    .select("id, name, type, description, photos, price_per_night_eur, max_guests")
    .eq("destination_id", destination.id)
    .eq("active", true)
    .limit(20);
  if (error) throw new Error(`partner stays query failed: ${error.message}`);
  // TODO(ical): once the iCal sync exists, drop stays with blocked nights
  // between checkin and checkout here.
  return partnerStayItems((data ?? []) as PartnerStayRow[], destination.slug, checkin, checkout, guests);
}

export async function quoteTransferBetween(
  from: DestinationRow,
  to: DestinationRow,
  guests: number,
): Promise<TransferItem | null> {
  if (!from.id || !to.id) throw new Error("transfer prices are not set up yet");
  // A route is priced in both directions.
  const { data, error } = await supabaseAdmin
    .from("transfer_prices")
    .select("id, vehicle, max_guests, price_eur, duration_minutes, is_placeholder")
    .eq("active", true)
    .or(
      `and(from_destination_id.eq.${from.id},to_destination_id.eq.${to.id}),` +
        `and(from_destination_id.eq.${to.id},to_destination_id.eq.${from.id})`,
    );
  if (error) throw new Error(`transfer query failed: ${error.message}`);
  return quoteTransfer((data ?? []) as TransferRow[], from.slug, to.slug, guests);
}
