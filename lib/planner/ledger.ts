// The ledger: every bookable item a tool has actually returned in a planner
// session, keyed by its ref.
//
// The model builds the final plan by citing refs. The server then prices the
// plan from the ledger, not from anything the model wrote, so a property or a
// price the tools never returned cannot reach the guest.
//
// Tool results are stored verbatim in planner_messages, so the ledger is
// rebuilt from the conversation on every turn rather than stored separately.

export type PartnerStayItem = {
  kind: "partner_stay";
  ref: string;
  name: string;
  destination: string;
  type: string;
  description: string | null;
  photo: string | null;
  maxGuests: number;
  pricePerNightEur: number;
  checkin: string;
  checkout: string;
  nights: number;
  totalEur: number;
};

export type HotelItem = {
  kind: "hotel";
  ref: string;
  hotelId: string;
  name: string;
  destination: string;
  stars: number | null;
  rating: number | null;
  reviews: number | null;
  /** The room priced, as the booking page names it. Missing in searches saved before it was kept. */
  room?: string | null;
  board: string | null;
  refundable: boolean;
  checkin: string;
  checkout: string;
  nights: number;
  totalEur: number;
  /** Taxes and fees not included in totalEur, paid at the hotel. */
  payLocallyEur: number;
  photo: string | null;
  distanceKm: number | null;
  bookingUrl: string | null;
};

export type ExperienceItem = {
  kind: "experience";
  ref: string;
  title: string;
  destination: string;
  fromPriceEur: number;
  rating: number | null;
  reviews: number | null;
  duration: string | null;
  photo: string | null;
  url: string;
};

export type TransferItem = {
  kind: "transfer";
  ref: string;
  from: string;
  to: string;
  vehicle: string;
  vehicles: number;
  guests: number;
  /** null: the price is not decided yet, so it is "on request". */
  totalEur: number | null;
  durationMinutes: number | null;
  /** Set on quotes saved before "on request" existed; true means the same. */
  placeholderPrice?: boolean;
};

export type LedgerItem = PartnerStayItem | HotelItem | ExperienceItem | TransferItem;

export type Ledger = Map<string, LedgerItem>;

/** What every planner tool returns to the model, serialised as JSON. */
export type ToolPayload = {
  source: string;
  results: LedgerItem[];
  note?: string;
};

const KINDS = new Set(["partner_stay", "hotel", "experience", "transfer"]);

function isLedgerItem(value: unknown): value is LedgerItem {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.ref === "string" && typeof v.kind === "string" && KINDS.has(v.kind);
}

/** Adds the items of one serialised tool result to the ledger. */
export function addToolResultToLedger(ledger: Ledger, serialised: string): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialised);
  } catch {
    return;
  }
  const results = (parsed as { results?: unknown })?.results;
  if (!Array.isArray(results)) return;
  for (const item of results) if (isLedgerItem(item)) ledger.set(item.ref, item);
}

/**
 * Rebuilds the ledger from stored message content. Only tool_result blocks
 * are read, and only their text: whatever the model or the guest wrote is
 * never a source of items.
 */
export function ledgerFromMessages(messages: readonly { role: string; content?: unknown }[]): Ledger {
  const ledger: Ledger = new Map();
  for (const message of messages) {
    if (message.role !== "user" || !Array.isArray(message.content)) continue;
    for (const block of message.content as { type?: string; content?: unknown; is_error?: boolean }[]) {
      if (block?.type !== "tool_result" || block.is_error) continue;
      if (typeof block.content === "string") addToolResultToLedger(ledger, block.content);
      else if (Array.isArray(block.content)) {
        for (const part of block.content as { type?: string; text?: unknown }[]) {
          if (part?.type === "text" && typeof part.text === "string") addToolResultToLedger(ledger, part.text);
        }
      }
    }
  }
  return ledger;
}
