/**
 * The Book link for one hotel offer. It points at our own
 * /api/hotels/{id}/book, which, when the guest clicks, asks Nuitee for a
 * fresh offer for the same room, board and cancellation terms, and sends the
 * guest straight to that room's checkout on the white-label site.
 *
 * Linking to the hotel's page instead showed every room, and a guest who
 * picked another one there (a twin, non-refundable) paid a very different
 * price from the plan's. Offers expire, so the link carries what to look for,
 * not an offer id. No server imports: client components build it too.
 */

export type BookStay = { checkin: string; checkout: string; adults: number; childrenAges: number[] };
/** What the plan or page priced; anything missing is not matched on. */
export type BookWant = { room?: string | null; board?: string | null; refundable?: boolean | null };

const ROOM_MAX = 120;
const BOARD_MAX = 80;

export function hotelBookPath(hotelId: string, stay: BookStay, want: BookWant): string {
  const q = new URLSearchParams({ checkin: stay.checkin, checkout: stay.checkout, adults: String(stay.adults) });
  if (stay.childrenAges.length) q.set("children", stay.childrenAges.join(","));
  if (want.room) q.set("room", want.room.slice(0, ROOM_MAX));
  if (want.board) q.set("board", want.board.slice(0, BOARD_MAX));
  if (typeof want.refundable === "boolean") q.set("refundable", want.refundable ? "1" : "0");
  return `/api/hotels/${encodeURIComponent(hotelId)}/book?${q}`;
}

/** The stay and wanted offer from a Book link's query, or null when it is malformed. */
export function parseBookQuery(q: URLSearchParams): { stay: BookStay; want: BookWant } | null {
  const checkin = q.get("checkin") ?? "";
  const checkout = q.get("checkout") ?? "";
  const adults = Number(q.get("adults"));
  const kids = q.get("children");
  const childrenAges = kids ? kids.split(",").map(Number) : [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkin) || !/^\d{4}-\d{2}-\d{2}$/.test(checkout)) return null;
  if (!Number.isInteger(adults) || childrenAges.some((a) => !Number.isInteger(a))) return null;
  const refundable = q.get("refundable");
  return {
    stay: { checkin, checkout, adults, childrenAges },
    want: {
      room: q.get("room")?.slice(0, ROOM_MAX) || null,
      board: q.get("board")?.slice(0, BOARD_MAX) || null,
      refundable: refundable === "1" ? true : refundable === "0" ? false : null,
    },
  };
}
