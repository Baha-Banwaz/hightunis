import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { formatZodError, publicInquirySchema } from "@/lib/validation";
import { consentRecord } from "@/lib/consent";
import { INQUIRY_ERRORS, type InquiryErrorCode } from "@/lib/i18n/text/inquiry";
import { emailAfterResponse } from "@/lib/enquiry-email/send";
import type { EnquiryDetails } from "@/lib/enquiry-email/messages";

// Public write path for the contact form, the estate booking form and the
// hotel pages' concierge request.
//
// The browser no longer talks to Supabase directly. Everything arrives here,
// is validated with zod, and is written with the service role from a fixed
// column list, so the client cannot set `status`, `id`, or any other column.
//
// Once the enquiry is saved, the team email and the guest's confirmation go
// out after the response (lib/enquiry-email), so email never holds up or
// breaks the form.

export const dynamic = "force-dynamic";

const MAX_PER_WINDOW = 5;
const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_BODY_BYTES = 32 * 1024;

/**
 * A refusal: the English text the forms have always shown, plus a code the
 * French site turns into French (lib/i18n/text/inquiry.ts).
 */
function failure(code: InquiryErrorCode, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error: INQUIRY_ERRORS.en[code], code }, { status, headers });
}

export async function POST(req: Request) {
  const limit = rateLimit(`inquiry:${clientIp(req)}`, MAX_PER_WINDOW, WINDOW_MS);
  if (!limit.ok) {
    return failure("rate_limited", 429, { "Retry-After": String(limit.retryAfterSeconds) });
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) {
    return failure("too_large", 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return failure("invalid", 400);
  }

  const parsed = publicInquirySchema.safeParse(body);
  if (!parsed.success) {
    // The field that failed first, so the French form can name it in French.
    const field = parsed.error.issues[0]?.path[0];
    return NextResponse.json(
      { error: formatZodError(parsed.error), code: "field", field: typeof field === "string" ? field : null },
      { status: 400 }
    );
  }
  const input = parsed.data;
  // English rows stay exactly as before: the column's default is 'en'. The
  // consent is stored in the words the person read.
  const language = input.locale === "fr" ? { locale: "fr" } : {};
  const consent = consentRecord(input.locale);

  // status is set here, never taken from the client.
  let row: Record<string, unknown>;
  // What the two emails say about it.
  let emailDetails: EnquiryDetails;

  if (input.kind === "contact") {
    row = {
      name: input.name,
      email: input.email,
      type: input.type,
      message: input.message,
      status: "new",
      // Recorded server-side from a shared constant, so the stored wording is
      // provably the wording that was displayed.
      ...consent,
      ...language,
    };
    emailDetails = { kind: "contact", subject: input.type, message: input.message };
  } else if (input.kind === "hotel") {
    if (input.checkOut <= input.checkIn) {
      return failure("check_out", 400);
    }

    // The hotel must be one the site shows.
    const { data: hotel } = await supabaseAdmin
      .from("hotels")
      .select("id, name, liteapi_id")
      .eq("id", input.hotelId)
      .eq("in_feed", true)
      .eq("hidden", false)
      .maybeSingle();

    if (!hotel) {
      return failure("unknown_hotel", 400);
    }

    const children = input.childrenAges.length;
    const guests = `${input.adults} ${input.adults === 1 ? "adult" : "adults"}${
      children ? `, ${children} ${children === 1 ? "child" : "children"} (ages ${input.childrenAges.join(", ")})` : ""
    }`;
    const details = [
      `Hotel request for ${hotel.name} (Nuitee ${hotel.liteapi_id})`,
      `Check-in: ${input.checkIn}`,
      `Check-out: ${input.checkOut}`,
      `Guests: ${guests}`,
      `Phone: ${input.phone}`,
      input.message ? `\n${input.message}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    row = {
      name: input.name,
      email: input.email,
      type: `Hotel - ${hotel.name}`,
      message: details,
      phone: input.phone,
      hotel_id: hotel.id,
      check_in: input.checkIn,
      check_out: input.checkOut,
      status: "new",
      ...consent,
      ...language,
    };
    emailDetails = {
      kind: "hotel",
      stayName: hotel.name,
      partnerRef: hotel.liteapi_id ?? null,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      adults: input.adults,
      childrenAges: input.childrenAges,
      message: input.message,
    };
  } else {
    if (input.checkOut <= input.checkIn) {
      return failure("check_out", 400);
    }

    // The property must exist and be published before we accept a booking for it.
    const { data: property } = await supabaseAdmin
      .from("properties")
      .select("id, name")
      .eq("id", input.propertyId)
      .eq("published", true)
      .single();

    if (!property) {
      return failure("unknown_property", 400);
    }

    // Reject dates that overlap an existing booking. The client checks this
    // too, but the client check is advisory only.
    const { data: clashes } = await supabaseAdmin
      .from("property_bookings")
      .select("id")
      .eq("property_id", input.propertyId)
      .lt("start_date", input.checkOut)
      .gt("end_date", input.checkIn)
      .limit(1);

    if (clashes && clashes.length > 0) {
      return failure("unavailable_dates", 409);
    }

    const details = [
      `Booking request for ${property.name}`,
      `Check-in: ${input.checkIn}`,
      `Check-out: ${input.checkOut}`,
      `Phone: ${input.phone}`,
      input.message ? `\n${input.message}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    row = {
      name: input.name,
      email: input.email,
      type: `Booking - ${property.name}`,
      message: details,
      phone: input.phone,
      property_id: input.propertyId,
      check_in: input.checkIn,
      check_out: input.checkOut,
      status: "new",
      ...consent,
      ...language,
    };
    emailDetails = { kind: "estate", stayName: property.name, checkIn: input.checkIn, checkOut: input.checkOut, message: input.message };
  }

  const { data: saved, error } = await supabaseAdmin.from("inquiries").insert([row]).select("id").single();

  if (error || !saved) {
    // Logged server-side; the client gets nothing that describes the schema.
    console.error("[inquiries] insert failed:", error?.message);
    return failure("failed", 500);
  }

  // After the response: the enquiry is saved whatever happens to the emails.
  emailAfterResponse({
    inquiryId: String(saved.id),
    locale: input.locale,
    name: input.name,
    email: input.email,
    phone: "phone" in input ? input.phone : null,
    ...emailDetails,
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
