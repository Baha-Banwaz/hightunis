// The final plan: what the model submits, and how the server turns that into
// the plan the guest sees.
//
// The model only chooses and orders items by ref and writes the words.
// Every name, photo and price on a card comes from the ledger (what the tools
// returned), and the totals are added up here.

import { z } from "zod";
import type { Ledger } from "./ledger.ts";
import type { PartyPrice } from "./experiences.ts";
import { TRANSPORT_ADD_ONS, type ExperienceLine, type Plan, type StayLine, type TransferLine, type TransportAddOn } from "./types.ts";
import { roundEur } from "./geo.ts";
import { hotelBookPath } from "../hotels/book-link.ts";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD");
const line = (max: number) => z.string().trim().min(1).max(max);
// No length limit: a ref that is not in the ledger (too long, mistyped,
// invented) is dropped by repricePlan rather than failing the whole plan,
// which would cost the guest another model round.
const ref = z.string().trim().min(1);

export const planDraftSchema = z.object({
  intro: line(1500),
  checkin: isoDate,
  checkout: isoDate,
  adults: z.number().int().min(1).max(20),
  children_ages: z.array(z.number().int().min(0).max(17)).max(10).default([]),
  days: z
    .array(
      z.object({
        date: isoDate,
        title: line(120),
        location: line(80),
        activities: z.array(line(300)).max(8).default([]),
      }),
    )
    .min(1)
    .max(30),
  stays: z.array(z.object({ ref })).max(10).default([]),
  experiences: z.array(z.object({ ref, date: isoDate.nullish() })).max(15).default([]),
  transfers: z.array(z.object({ ref, date: isoDate.nullish() })).max(10).default([]),
  notes: z.array(line(300)).max(8).default([]),
});

export type PlanDraft = z.infer<typeof planDraftSchema>;

/** The JSON schema the model sees for submit_plan. Mirrors planDraftSchema. */
export const SUBMIT_PLAN_INPUT_SCHEMA = {
  type: "object",
  properties: {
    intro: { type: "string", description: "Two or three calm sentences introducing the trip, in the HighTunis voice." },
    checkin: { type: "string", description: "First night, YYYY-MM-DD" },
    checkout: { type: "string", description: "Departure day, YYYY-MM-DD" },
    adults: { type: "integer", minimum: 1 },
    children_ages: { type: "array", items: { type: "integer", minimum: 0, maximum: 17 } },
    days: {
      type: "array",
      description: "One entry per day of the trip, in order.",
      items: {
        type: "object",
        properties: {
          date: { type: "string", description: "YYYY-MM-DD" },
          title: { type: "string", description: "Short title, e.g. 'Arrival in Djerba'" },
          location: { type: "string", description: "Destination name" },
          activities: { type: "array", items: { type: "string" }, description: "What the day holds, one short line each" },
        },
        required: ["date", "title", "location", "activities"],
      },
    },
    stays: {
      type: "array",
      description: "The stays chosen, in trip order. Each ref must come from search_partner_stays or search_hotels.",
      items: { type: "object", properties: { ref: { type: "string" } }, required: ["ref"] },
    },
    experiences: {
      type: "array",
      description:
        "Experiences chosen. Each ref must come from search_experiences. Give each the day it is planned for: it is then priced for the whole party on that day, and left out if it cannot take this party.",
      items: {
        type: "object",
        properties: { ref: { type: "string" }, date: { type: "string", description: "YYYY-MM-DD: the day of the trip it is planned for" } },
        required: ["ref"],
      },
    },
    transfers: {
      type: "array",
      description: "Transfers chosen. Each ref must come from quote_transfer.",
      items: {
        type: "object",
        properties: { ref: { type: "string" }, date: { type: "string", description: "YYYY-MM-DD, optional" } },
        required: ["ref"],
      },
    },
    notes: {
      type: "array",
      items: { type: "string" },
      description: "Short practical notes: city tax paid locally, anything to confirm, gaps you could not fill.",
    },
  },
  required: ["intro", "checkin", "checkout", "adults", "days", "stays", "experiences", "transfers", "notes"],
} as const;

export type RepriceResult = {
  plan: Plan;
  dropped: string[];
  /** Experiences left out because they cannot be booked for this party on that day. */
  unbookable: { title: string; date: string | null; reason: string }[];
};

/**
 * Builds the guest-facing plan from a validated draft and the ledger.
 * Refs the tools never returned, or of the wrong kind, are dropped and
 * reported, never priced.
 */
export function repricePlan(
  draft: PlanDraft,
  ledger: Ledger,
  destinationName: (slug: string) => string,
  partyPrices: ReadonlyMap<string, PartyPrice> = new Map(),
  /** Hotel photo galleries by stay ref, for the plan's quiet days. */
  galleries: ReadonlyMap<string, string[]> = new Map(),
): RepriceResult {
  const dropped: string[] = [];
  const unbookable: RepriceResult["unbookable"] = [];
  const seen = new Set<string>();
  const take = (ref: string) => {
    if (seen.has(ref)) return undefined;
    seen.add(ref);
    const item = ledger.get(ref);
    if (!item) dropped.push(ref.length > 40 ? `${ref.slice(0, 40)}…` : ref);
    return item;
  };

  const travellers = draft.adults + draft.children_ages.length;

  const stays: StayLine[] = [];
  for (const { ref } of draft.stays) {
    const item = take(ref);
    if (!item) continue;
    if (item.kind === "partner_stay") {
      stays.push({
        ref,
        kind: "partner",
        name: item.name,
        destination: destinationName(item.destination),
        type: item.type,
        photo: item.photo,
        rating: null,
        reviews: null,
        stars: null,
        room: null,
        board: null,
        refundable: null,
        checkin: item.checkin,
        checkout: item.checkout,
        nights: item.nights,
        totalEur: item.totalEur,
        payLocallyEur: 0,
        bookedBy: "hightunis",
        bookingUrl: null,
      });
    } else if (item.kind === "hotel") {
      stays.push({
        ref,
        kind: "hotel",
        name: item.name,
        destination: destinationName(item.destination),
        type: null,
        photo: item.photo,
        ...(galleries.get(ref)?.length ? { photos: galleries.get(ref) } : {}),
        rating: item.rating,
        reviews: item.reviews,
        stars: item.stars,
        room: item.room ?? null,
        board: item.board,
        refundable: item.refundable,
        checkin: item.checkin,
        checkout: item.checkout,
        nights: item.nights,
        totalEur: item.totalEur,
        payLocallyEur: item.payLocallyEur,
        // With a white-label page the guest books it there; without one,
        // HighTunis books it as part of the request. Book goes through our
        // link, which opens the checkout for this very room and rate.
        bookedBy: item.bookingUrl ? "partner_link" : "hightunis",
        bookingUrl: item.bookingUrl
          ? hotelBookPath(
              item.hotelId,
              { checkin: item.checkin, checkout: item.checkout, adults: draft.adults, childrenAges: draft.children_ages },
              { room: item.room, board: item.board, refundable: item.refundable },
            )
          : null,
      });
    } else {
      dropped.push(ref);
    }
  }
  stays.sort((a, b) => a.checkin.localeCompare(b.checkin));

  const experiences: ExperienceLine[] = [];
  for (const { ref, date } of draft.experiences) {
    const item = take(ref);
    if (!item) continue;
    if (item.kind !== "experience") {
      dropped.push(ref);
      continue;
    }
    const party = partyPrices.get(ref);
    if (party && !party.bookable) {
      unbookable.push({ title: item.title, date: date ?? null, reason: party.reason });
      continue;
    }
    experiences.push({
      ref,
      title: item.title,
      destination: destinationName(item.destination),
      date: date ?? null,
      ...(party
        ? { fromPriceEur: roundEur(party.totalEur / travellers), totalEur: party.totalEur, priceForParty: true }
        : { fromPriceEur: item.fromPriceEur, totalEur: roundEur(item.fromPriceEur * travellers) }),
      rating: item.rating,
      reviews: item.reviews,
      duration: item.duration,
      photo: item.photo,
      url: item.url,
      bookedBy: "partner_link",
    });
  }

  const transfers: TransferLine[] = [];
  for (const { ref, date } of draft.transfers) {
    const item = take(ref);
    if (!item) continue;
    if (item.kind !== "transfer") {
      dropped.push(ref);
      continue;
    }
    transfers.push({
      ref,
      from: destinationName(item.from),
      to: destinationName(item.to),
      vehicle: item.vehicle,
      vehicles: item.vehicles,
      date: date ?? null,
      // Quotes saved before "on request" existed carry placeholderPrice.
      totalEur: item.placeholderPrice ? null : item.totalEur,
      durationMinutes: item.durationMinutes,
      bookedBy: "hightunis",
    });
  }

  // Prices on request (null) are left out of every total and counted instead.
  const sum = (xs: { totalEur: number | null }[]) => roundEur(xs.reduce((s, x) => s + (x.totalEur ?? 0), 0));
  const staysEur = sum(stays);
  const transfersEur = sum(transfers);
  const experiencesEur = sum(experiences);
  const everything = [...stays, ...experiences, ...transfers];

  const plan: Plan = {
    intro: draft.intro,
    checkin: draft.checkin,
    checkout: draft.checkout,
    adults: draft.adults,
    childrenAges: draft.children_ages,
    days: draft.days.map((d) => ({ date: d.date, title: d.title, location: d.location, activities: d.activities })),
    stays,
    experiences,
    transfers,
    notes: draft.notes,
    totals: {
      staysEur,
      transfersEur,
      experiencesEur,
      totalEur: roundEur(staysEur + transfersEur + experiencesEur),
      payLocallyEur: roundEur(stays.reduce((s, x) => s + x.payLocallyEur, 0)),
      partnerLinksEur: sum(everything.filter((x) => x.bookedBy === "partner_link")),
      hightunisEur: sum(everything.filter((x) => x.bookedBy === "hightunis")),
      onRequestCount: transfers.filter((t) => t.totalEur === null).length,
    },
  };

  return { plan, dropped, unbookable };
}

/** The plan as plain text, for the admin inbox and the email. */
export function planSummaryText(plan: Plan): string {
  const eur = (n: number) => `EUR ${n.toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  const how = (b: string) => (b === "partner_link" ? "guest books via partner link" : "HighTunis to arrange");
  const party = `${plan.adults} adult${plan.adults === 1 ? "" : "s"}${
    plan.childrenAges.length ? `, ${plan.childrenAges.length} child${plan.childrenAges.length === 1 ? "" : "ren"} (${plan.childrenAges.join(", ")})` : ""
  }`;
  const lines = [
    `AI trip plan: ${plan.checkin} to ${plan.checkout}, ${party}`,
    "",
    "DAYS",
    ...plan.days.map((d) => `${d.date}  ${d.location}: ${d.title}${d.activities.length ? ` (${d.activities.join("; ")})` : ""}`),
  ];
  if (plan.stays.length) {
    lines.push("", "STAYS");
    for (const s of plan.stays) {
      lines.push(
        `- ${s.name}${s.room ? ` (${s.room}${s.board ? `, ${s.board}` : ""})` : ""}, ${s.destination}, ${s.checkin} to ${s.checkout} (${s.nights} nights): ${eur(s.totalEur)}` +
          `${s.payLocallyEur ? ` + ${eur(s.payLocallyEur)} paid locally` : ""}` +
          `${s.refundable === false ? ", non-refundable" : ""} [${s.kind === "partner" ? "partner stay" : "LiteAPI hotel"}; ${how(s.bookedBy)}; ${s.ref}]`,
      );
    }
  }
  if (plan.experiences.length) {
    lines.push("", "EXPERIENCES");
    for (const e of plan.experiences) {
      const price = e.priceForParty ? `${eur(e.totalEur)} for the party` : `from ${eur(e.fromPriceEur)} pp, ${eur(e.totalEur)} total`;
      lines.push(`- ${e.title}${e.date ? `, ${e.date}` : ""}: ${price} [${how(e.bookedBy)}; ${e.url}]`);
    }
  }
  if (plan.transfers.length) {
    lines.push("", "TRANSFERS");
    for (const t of plan.transfers) {
      lines.push(
        `- ${t.from} to ${t.to}${t.date ? `, ${t.date}` : ""}: ${t.vehicles} x ${t.vehicle}, ${t.totalEur === null ? "PRICE ON REQUEST" : eur(t.totalEur)} [${how(t.bookedBy)}]`,
      );
    }
  }
  lines.push(
    "",
    `TOTAL ${eur(plan.totals.totalEur)} (stays ${eur(plan.totals.staysEur)}, transfers ${eur(plan.totals.transfersEur)}, experiences ${eur(plan.totals.experiencesEur)})`,
    `HighTunis to arrange: ${eur(plan.totals.hightunisEur)}; booked by the guest via partner links: ${eur(plan.totals.partnerLinksEur)}`,
  );
  // Plans saved before onRequestCount existed have no such field.
  if (plan.totals.onRequestCount) {
    lines.push(`Not in the total: ${plan.totals.onRequestCount} transfer${plan.totals.onRequestCount === 1 ? "" : "s"} on request, to quote to the guest`);
  }
  if (plan.totals.payLocallyEur) lines.push(`Paid locally at hotels: ${eur(plan.totals.payLocallyEur)}`);
  if (plan.notes.length) lines.push("", "NOTES", ...plan.notes.map((n) => `- ${n}`));
  return lines.join("\n");
}

/**
 * The transport add-ons a guest chose, as a block for the inquiry text, in
 * date order. Empty when there are none.
 */
export function addOnsText(addOns: TransportAddOn[] | undefined): string {
  if (!addOns?.length) return "";
  const lines = [...addOns]
    .sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))
    .map((a) => `- ${a.date}: ${TRANSPORT_ADD_ONS[a.kind]}`);
  return ["TRANSPORT ADD-ONS (price on request)", ...lines].join("\n");
}

/**
 * The plan's experiences the guest removed on the day cards, as a block for
 * the inquiry text. Refs are matched against the stored plan. Empty when
 * there are none.
 */
export function removedExperiencesText(plan: Plan, refs: string[] | undefined): string {
  if (!refs?.length) return "";
  const wanted = new Set(refs);
  const lines = plan.experiences.filter((e) => wanted.has(e.ref)).map((e) => `- ${e.date ?? "no date"}: ${e.title}`);
  return lines.length ? ["EXPERIENCES THE GUEST REMOVED", ...lines].join("\n") : "";
}

/**
 * The plan's transfers the guest switched off on the day cards, as a block
 * for the inquiry text. Refs are matched against the stored plan, so only
 * real transfers are listed. Empty when there are none.
 */
export function removedTransfersText(plan: Plan, refs: string[] | undefined): string {
  if (!refs?.length) return "";
  const wanted = new Set(refs);
  const lines = plan.transfers
    .filter((t) => wanted.has(t.ref))
    .map((t) => `- ${t.date ?? "no date"}: ${t.from} → ${t.to}, ${t.vehicles > 1 ? `${t.vehicles} × ` : ""}private ${t.vehicle}`);
  return lines.length ? ["TRANSFERS THE GUEST REMOVED", ...lines].join("\n") : "";
}
