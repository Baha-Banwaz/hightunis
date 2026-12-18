// The planner's tools: four searches and submit_plan.
//
// Kept few and narrow on purpose. The model never sees a supplier API, a key
// or a URL template: each tool takes a destination slug and dates, and
// returns compact items with a ref.

import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import type { Destination, Plan } from "./types.ts";
import type { Ledger, LedgerItem, ToolPayload } from "./ledger.ts";
import { findDestination } from "./destinations-seed.ts";
import { checkExperienceDates, checkStayDates } from "./geo.ts";
import { parseMarginPercent, searchHotels, SupplierError } from "./liteapi.ts";
import { experienceProviderFromEnv, type PartyPrice } from "./experiences.ts";
import { loadDestinations, quoteTransferBetween, searchPartnerStays } from "./data.ts";
import { planDraftSchema, repricePlan, SUBMIT_PLAN_INPUT_SCHEMA, type PlanDraft } from "./plan.ts";
import { TtlCache } from "./ttl-cache.ts";
import { hotelDetails } from "../hotels/liteapi-content.ts";
import type { Locale } from "../i18n/locales.ts";

type Tool = Anthropic.Beta.BetaTool;

const dateProp = { type: "string", description: "YYYY-MM-DD" } as const;
const destinationProp = { type: "string", description: "Destination slug from the list in the system prompt" } as const;

const BASE_TOOLS: Tool[] = [
  {
    name: "search_partner_stays",
    description:
      "Search HighTunis's own partner stays (villas, dars, desert camps) in one destination for the given dates and party size. Returns stays with a ref, nightly price and total. Show these first when they fit.",
    input_schema: {
      type: "object",
      properties: {
        destination: destinationProp,
        checkin: dateProp,
        checkout: dateProp,
        guests: { type: "integer", minimum: 1, description: "Adults plus children" },
      },
      required: ["destination", "checkin", "checkout", "guests"],
    },
  },
  {
    name: "search_hotels",
    description:
      "Search live hotel rates in one destination for the given dates. Returns up to five hotels, best first, with a ref, rating, board, refundable flag, total price in EUR and any taxes paid locally.",
    input_schema: {
      type: "object",
      properties: {
        destination: destinationProp,
        checkin: dateProp,
        checkout: dateProp,
        adults: { type: "integer", minimum: 1 },
        children_ages: { type: "array", items: { type: "integer", minimum: 0, maximum: 17 } },
        style: {
          type: "string",
          enum: ["any", "boutique", "resort", "guesthouse_dar_villa"],
          description: "guesthouse_dar_villa limits results to guest houses, dars and villas",
        },
        wishes: {
          type: "string",
          description: "Optional short free-text wishes, e.g. 'beachfront with a spa'",
        },
      },
      required: ["destination", "checkin", "checkout", "adults"],
    },
  },
  {
    name: "search_experiences",
    description:
      "Search bookable day experiences (tours, excursions, activities of 1-12 hours) in one destination, best matches first. Pass the days the guest spends there as from/to so only experiences running then come back: a longer stay gets more results (five for a few days, up to twelve for a fortnight). May return nothing; then plan activities without prices.",
    input_schema: {
      type: "object",
      properties: {
        destination: destinationProp,
        interests: { type: "array", items: { type: "string" }, description: "e.g. ['desert', 'food', 'history']" },
        from: { type: "string", description: "First day in the destination, YYYY-MM-DD" },
        to: { type: "string", description: "Last day in the destination, YYYY-MM-DD (the same as from for one day)" },
      },
      required: ["destination", "interests"],
    },
  },
  {
    name: "quote_transfer",
    description: "Price a private transfer between two destinations for the whole party.",
    input_schema: {
      type: "object",
      properties: {
        from: destinationProp,
        to: destinationProp,
        guests: { type: "integer", minimum: 1 },
      },
      required: ["from", "to", "guests"],
    },
  },
  {
    name: "submit_plan",
    description:
      "Submit the finished plan. Call once per plan, after the searches. Cite only refs returned by the search tools in this conversation; the guest sees cards built from those refs.",
    input_schema: SUBMIT_PLAN_INPUT_SCHEMA as unknown as Tool["input_schema"],
  },
];

export const PLANNER_TOOLS: Tool[] = BASE_TOOLS.map((tool) => ({
  ...tool,
  // Streams tool inputs as they are written; the server then does not
  // validate them, so every input is checked with zod below.
  eager_input_streaming: true,
}));

// Cache breakpoint on the last tool: the tools and the system prompt are
// identical across requests.
PLANNER_TOOLS[PLANNER_TOOLS.length - 1] = {
  ...PLANNER_TOOLS[PLANNER_TOOLS.length - 1]!,
  cache_control: { type: "ephemeral" },
};

// --- input validation ----------------------------------------------------------

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const slug = z.string().trim().min(1).max(80);

const inputs = {
  search_partner_stays: z.object({ destination: slug, checkin: isoDate, checkout: isoDate, guests: z.number().int().min(1).max(30) }),
  search_hotels: z.object({
    destination: slug,
    checkin: isoDate,
    checkout: isoDate,
    adults: z.number().int().min(1).max(20),
    children_ages: z.array(z.number().int().min(0).max(17)).max(10).default([]),
    style: z.enum(["any", "boutique", "resort", "guesthouse_dar_villa"]).default("any"),
    wishes: z.string().max(200).optional(),
  }),
  search_experiences: z.object({
    destination: slug,
    interests: z.array(z.string().max(60)).max(10).default([]),
    from: isoDate.optional(),
    to: isoDate.optional(),
  }),
  quote_transfer: z.object({ from: slug, to: slug, guests: z.number().int().min(1).max(30) }),
};

// --- execution -------------------------------------------------------------------

export type ToolContext = {
  ledger: Ledger;
  today: string;
  /** The guest's site: "fr" asks Viator for French titles. Defaults to "en". */
  locale?: Locale;
  env: {
    LITEAPI_KEY?: string;
    LITEAPI_WHITELABEL_URL?: string;
    LITEAPI_MARGIN_PERCENT?: string;
    VIATOR_API_KEY?: string;
  };
};

export type ToolOutcome = {
  /** JSON sent back to the model as the tool_result. */
  content: string;
  isError: boolean;
  /** Short status line for the panel, e.g. "Searching hotels in Djerba". */
  label: string;
  plan?: Plan;
  /**
   * The model's own mistake (invalid input, unknown destination, dates in
   * the past), caught before any source was asked. It is told what to fix;
   * the guest is not shown it, and it does not use up the search budget.
   */
  inputError?: boolean;
};

const payload = (p: ToolPayload) => JSON.stringify(p);
const failure = (label: string, message: string): ToolOutcome => ({
  content: JSON.stringify({ error: message }),
  isError: true,
  label,
  inputError: true,
});
/** A source that could not answer: shown to the guest as a step that did not work. */
const unavailable = (label: string, message: string): ToolOutcome => ({
  content: JSON.stringify({ error: message }),
  isError: true,
  label,
});

export function toolLabel(name: string, input: unknown, destinations: Destination[]): string {
  const i = (input ?? {}) as Record<string, unknown>;
  const place = (v: unknown) => (typeof v === "string" ? findDestination(destinations, v)?.name ?? v : "");
  switch (name) {
    case "search_partner_stays":
      return `Looking at our own stays in ${place(i.destination)}`;
    case "search_hotels":
      return `Searching hotels in ${place(i.destination)}`;
    case "search_experiences":
      return `Finding experiences in ${place(i.destination)}`;
    case "quote_transfer":
      return `Pricing the drive from ${place(i.from)} to ${place(i.to)}`;
    case "submit_plan":
      return "Putting your plan together";
    default:
      return "Working";
  }
}

/**
 * Checks each dated experience in the plan with the provider for the real
 * party, all at once. A check that fails or times out keeps the search price,
 * so a slow supplier never holds the plan back.
 */
async function priceExperiencesForParty(draft: PlanDraft, ctx: ToolContext): Promise<Map<string, PartyPrice>> {
  const provider = experienceProviderFromEnv(ctx.env, ctx.locale);
  const prices = new Map<string, PartyPrice>();
  if (!provider.priceFor) return prices;
  const party = { adults: draft.adults, childrenAges: draft.children_ages };
  const jobs = draft.experiences.flatMap(({ ref, date }) => {
    const item = ctx.ledger.get(ref);
    if (!date || item?.kind !== "experience" || !ref.startsWith("exp:")) return [];
    return [
      provider.priceFor!(ref.slice(4), date, party).then((price) => {
        if (price) prices.set(ref, price);
      }),
    ];
  });
  const settled = await Promise.allSettled(jobs);
  for (const r of settled) if (r.status === "rejected") console.error("[planner] experience price check failed:", r.reason instanceof Error ? r.reason.message : r.reason);
  return prices;
}

/** Photos per stay card: enough for two weeks of quiet days without a repeat. */
const GALLERY_SIZE = 10;
/** A hotel's gallery barely changes: kept a day, so a refinement does not ask again. */
const galleryCache = new TtlCache<string[]>(24 * 60 * 60 * 1000, 300);

/**
 * The photo galleries of the hotels in the plan, by stay ref, fetched while
 * the experiences are priced. Only for the plan's quiet days, so a gallery
 * that fails or is slow is left out and the card keeps the hotel's main photo.
 */
async function stayGalleries(draft: PlanDraft, ctx: ToolContext): Promise<Map<string, string[]>> {
  const galleries = new Map<string, string[]>();
  const apiKey = ctx.env.LITEAPI_KEY;
  if (!apiKey) return galleries;
  const jobs = draft.stays.map(async ({ ref }) => {
    const item = ctx.ledger.get(ref);
    if (item?.kind !== "hotel") return;
    let photos = galleryCache.get(item.hotelId);
    if (!photos) {
      photos = (await hotelDetails(item.hotelId, { apiKey, timeoutMs: 4000, retries: 0 })).photos.slice(0, GALLERY_SIZE);
      galleryCache.set(item.hotelId, photos);
    }
    if (photos.length) galleries.set(ref, photos);
  });
  const settled = await Promise.allSettled(jobs);
  for (const r of settled) if (r.status === "rejected") console.error("[planner] hotel photos failed:", r.reason instanceof Error ? r.reason.message : r.reason);
  return galleries;
}

function remember(ledger: Ledger, items: LedgerItem[]) {
  for (const item of items) ledger.set(item.ref, item);
}

export async function executeTool(name: string, rawInput: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  const destinations = await loadDestinations();
  const label = toolLabel(name, rawInput, destinations);
  const unknownDestination = (q: string) =>
    failure(label, `Unknown destination "${q}". Use one of: ${destinations.map((d) => d.slug).join(", ")}.`);

  try {
    switch (name) {
      case "search_partner_stays": {
        const parsed = inputs.search_partner_stays.safeParse(rawInput);
        if (!parsed.success) return failure(label, `Invalid input: ${parsed.error.issues[0]?.message ?? "check the fields"}`);
        const { destination, checkin, checkout, guests } = parsed.data;
        const dest = findDestination(destinations, destination);
        if (!dest) return unknownDestination(destination);
        const dateError = checkStayDates(checkin, checkout, ctx.today);
        if (dateError) return failure(label, dateError);
        const results = await searchPartnerStays(dest, checkin, checkout, guests);
        remember(ctx.ledger, results);
        return {
          content: payload({
            source: "hightunis_partner_stays",
            results,
            note: results.length ? undefined : "No partner stay fits these dates and this party; use hotels.",
          }),
          isError: false,
          label,
        };
      }

      case "search_hotels": {
        const parsed = inputs.search_hotels.safeParse(rawInput);
        if (!parsed.success) return failure(label, `Invalid input: ${parsed.error.issues[0]?.message ?? "check the fields"}`);
        const p = parsed.data;
        const dest = findDestination(destinations, p.destination);
        if (!dest) return unknownDestination(p.destination);
        const dateError = checkStayDates(p.checkin, p.checkout, ctx.today);
        if (dateError) return failure(label, dateError);
        if (!ctx.env.LITEAPI_KEY) return unavailable(label, "Hotel search is not available right now. Plan with partner stays, or say hotels will be proposed by HighTunis.");
        const results = await searchHotels(
          {
            destination: dest,
            checkin: p.checkin,
            checkout: p.checkout,
            adults: p.adults,
            childrenAges: p.children_ages,
            style: p.style,
            wishes: p.wishes,
          },
          {
            apiKey: ctx.env.LITEAPI_KEY,
            bookingUrlTemplate: ctx.env.LITEAPI_WHITELABEL_URL,
            marginPercent: parseMarginPercent(ctx.env.LITEAPI_MARGIN_PERCENT),
            timeoutMs: 8000,
          },
        );
        remember(ctx.ledger, results);
        return {
          content: payload({
            source: "liteapi_hotels",
            results,
            note: results.length ? "Prices are totals for the whole stay in EUR. payLocallyEur is paid at the hotel." : "No hotel with availability matched in this area.",
          }),
          isError: false,
          label,
        };
      }

      case "search_experiences": {
        const parsed = inputs.search_experiences.safeParse(rawInput);
        if (!parsed.success) return failure(label, `Invalid input: ${parsed.error.issues[0]?.message ?? "check the fields"}`);
        const dest = findDestination(destinations, parsed.data.destination);
        if (!dest) return unknownDestination(parsed.data.destination);
        const { from, to } = parsed.data;
        const dateError = checkExperienceDates(from, to, ctx.today);
        if (dateError) return failure(label, dateError);
        const dates = from ? { from, to: to ?? from } : undefined;
        const { items, note } = await experienceProviderFromEnv(ctx.env, ctx.locale).search(dest, parsed.data.interests, dates);
        remember(ctx.ledger, items);
        return {
          content: payload({ source: "experiences", results: items, note: note ?? (items.length ? "fromPriceEur is a starting price per person, usually for two. submit_plan prices each chosen experience for the real party on its day, so quote experience prices from the plan, not from here." : undefined) }),
          isError: false,
          label,
        };
      }

      case "quote_transfer": {
        const parsed = inputs.quote_transfer.safeParse(rawInput);
        if (!parsed.success) return failure(label, `Invalid input: ${parsed.error.issues[0]?.message ?? "check the fields"}`);
        const from = findDestination(destinations, parsed.data.from);
        const to = findDestination(destinations, parsed.data.to);
        if (!from) return unknownDestination(parsed.data.from);
        if (!to) return unknownDestination(parsed.data.to);
        if (from.slug === to.slug) return failure(label, "From and to are the same destination; no transfer needed.");
        const quote = await quoteTransferBetween(from, to, parsed.data.guests);
        const results = quote ? [quote] : [];
        remember(ctx.ledger, results);
        return {
          content: payload({
            source: "hightunis_transfers",
            results,
            note: !quote
              ? "No set price for this route; HighTunis will quote it. Mention it in the notes."
              : quote.totalEur === null
                ? "totalEur is null: the price is on request. Include the transfer by its ref; the guest sees \"price on request\" and HighTunis quotes it. Never state or estimate a price for it."
                : undefined,
          }),
          isError: false,
          label,
        };
      }

      case "submit_plan": {
        const parsed = planDraftSchema.safeParse(rawInput);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          return failure(label, `The plan is not valid: ${issue ? `${issue.path.join(".")}: ${issue.message}` : "check the fields"}. Fix it and call submit_plan again.`);
        }
        if (parsed.data.checkout <= parsed.data.checkin) return failure(label, "checkout must be after checkin.");
        const nameOf = (s: string) => destinations.find((d) => d.slug === s)?.name ?? s;
        const [partyPrices, galleries] = await Promise.all([priceExperiencesForParty(parsed.data, ctx), stayGalleries(parsed.data, ctx)]);
        const { plan, dropped, unbookable } = repricePlan(parsed.data, ctx.ledger, nameOf, partyPrices, galleries);
        return {
          content: JSON.stringify({
            status: "shown_to_guest",
            totalEur: plan.totals.totalEur,
            ...(dropped.length
              ? { removed_refs: dropped, warning: "These refs were not returned by any search in this conversation and were removed from the plan." }
              : {}),
            ...(unbookable.length
              ? {
                  left_out_experiences: unbookable,
                  experiences_note:
                    "These experiences cannot be booked for this party on that day and were left out of the plan. Tell the guest in one short line, or search again and call submit_plan with another choice.",
                }
              : {}),
          }),
          isError: false,
          label,
          plan,
        };
      }

      default:
        return failure(label, `Unknown tool ${name}.`);
    }
  } catch (err) {
    // One source failing must not sink the plan: the model gets a short,
    // generic error and carries on with the others. Details stay in the log.
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    console.error(`[planner] ${name} failed:`, err instanceof Error ? err.message : err);
    const message = timedOut
      ? "This source did not answer in time. Continue without it and mention that HighTunis will complete this part."
      : err instanceof SupplierError
        ? "This source is unavailable right now. Continue without it and mention that HighTunis will complete this part."
        : "This search failed. Continue without it and mention that HighTunis will complete this part.";
    return unavailable(label, message);
  }
}
