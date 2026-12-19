// Shapes shared by the planner's server code and the panel in the browser.
// Nothing in this file may hold or reference a secret: the panel imports it.

import type { PlannerErrorCode } from "../i18n/text/planner.ts";

export type Destination = {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  radius_m: number;
  viator_destination_id: string | null;
};

/** How an item gets booked: through the provider's own page, or by us. */
export type BookedBy = "partner_link" | "hightunis";

export type StayLine = {
  ref: string;
  kind: "partner" | "hotel";
  name: string;
  destination: string;
  type: string | null;
  photo: string | null;
  /**
   * More of the stay's photos, the cover first, for the plan's quiet days so
   * they do not all show the same picture. Missing when the gallery could not
   * be fetched, and in plans saved before it was kept.
   */
  photos?: string[];
  rating: number | null;
  reviews: number | null;
  stars: number | null;
  /**
   * The room the price is for, as the booking page names it, so the guest
   * picks the same one there. Missing in plans saved before it was kept.
   */
  room?: string | null;
  board: string | null;
  refundable: boolean | null;
  checkin: string;
  checkout: string;
  nights: number;
  totalEur: number;
  /** Taxes and fees not in the total, paid at the hotel (city tax and so on). */
  payLocallyEur: number;
  bookedBy: BookedBy;
  bookingUrl: string | null;
};

export type ExperienceLine = {
  ref: string;
  title: string;
  destination: string;
  date: string | null;
  fromPriceEur: number;
  /**
   * With priceForParty, Viator's price for this party on this day (and
   * fromPriceEur is that total per head). Without it, the search's per-person
   * "from" price x travellers.
   */
  totalEur: number;
  priceForParty?: boolean;
  rating: number | null;
  reviews: number | null;
  duration: string | null;
  photo: string | null;
  url: string;
  bookedBy: "partner_link";
};

export type TransferLine = {
  ref: string;
  from: string;
  to: string;
  vehicle: string;
  vehicles: number;
  date: string | null;
  /** null when the price is on request: HighTunis quotes it on confirming. */
  totalEur: number | null;
  durationMinutes: number | null;
  bookedBy: "hightunis";
};

export type PlanDay = {
  date: string;
  title: string;
  location: string;
  activities: string[];
};

export type Plan = {
  intro: string;
  checkin: string;
  checkout: string;
  adults: number;
  childrenAges: number[];
  days: PlanDay[];
  stays: StayLine[];
  experiences: ExperienceLine[];
  transfers: TransferLine[];
  notes: string[];
  totals: {
    staysEur: number;
    transfersEur: number;
    experiencesEur: number;
    totalEur: number;
    payLocallyEur: number;
    /** Part of the total the guest books and pays on a partner's page. */
    partnerLinksEur: number;
    /** Part of the total HighTunis arranges and confirms by hand. */
    hightunisEur: number;
    /** Items whose price is on request, left out of every total above. */
    onRequestCount: number;
  };
};

/** One line of the NDJSON stream from /api/planner. */
export type PlannerEvent =
  | { type: "session"; sessionId: string }
  | { type: "text"; delta: string }
  /** "skipped": the call was the model's own mistake; the panel drops the step. */
  | { type: "tool"; name: string; label: string; status: "running" | "done" | "failed" | "skipped" }
  | { type: "plan"; plan: Plan }
  /** code: the browser shows its own words for it (lib/i18n/text/planner.ts); message is in the guest's language. */
  | { type: "error"; code: PlannerErrorCode; message: string; retryable: boolean }
  | { type: "done" };

/**
 * Transport the guest can add to a plan from its day cards. Priced on request:
 * they are not in the plan's totals, and reach HighTunis with "Request this
 * plan" as a list in the inquiry.
 */
export const TRANSPORT_ADD_ONS = {
  airport_pickup: "Airport pickup",
  airport_dropoff: "Airport drop-off",
  private_driver: "Private driver for the day",
} as const;

export type TransportAddOnKind = keyof typeof TRANSPORT_ADD_ONS;
export const TRANSPORT_ADD_ON_KINDS = Object.keys(TRANSPORT_ADD_ONS) as [TransportAddOnKind, ...TransportAddOnKind[]];

export type TransportAddOn = { kind: TransportAddOnKind; date: string };
