import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { formatZodError, planEnquirySchema } from "@/lib/validation";
import { consentRecord } from "@/lib/consent";
import { sendEmail } from "@/lib/email";
import { SITE_CONFIG } from "@/lib/site-config";
import { latestPlan } from "@/lib/planner/session";
import { addOnsText, planSummaryText, removedExperiencesText, removedTransfersText } from "@/lib/planner/plan";

// "Request this plan". Saves the plan as an ordinary inquiry, so it lands in
// the /admin inbox with the usual status workflow, then emails the team.
//
// The plan is loaded from the session on the server, never taken from the
// browser, so the prices the team sees are the prices the server worked out.
//
// Errors keep their English words and add a code (and the field, for a
// field), which the French site turns into French (enquiryErrorText).

export const dynamic = "force-dynamic";

const MAX_PER_WINDOW = 5;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_BODY_BYTES = 16 * 1024;

export async function POST(req: Request) {
  const limit = rateLimit(`planner-enquiry:${clientIp(req)}`, MAX_PER_WINDOW, WINDOW_MS);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many submissions. Please try again later.", code: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Request is too large", code: "too_large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid request", code: "invalid" }, { status: 400 });
  }

  const parsed = planEnquirySchema.safeParse(body);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return NextResponse.json(
      { error: formatZodError(parsed.error), code: "field", ...(typeof field === "string" ? { field } : {}) },
      { status: 400 },
    );
  }
  const input = parsed.data;

  let plan;
  try {
    plan = await latestPlan(input.sessionId);
  } catch (err) {
    console.error("[planner-enquiry] could not load the plan:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "We could not record your request. Please try again.", code: "failed" }, { status: 500 });
  }
  if (!plan) {
    return NextResponse.json({ error: "There is no plan to send yet. Ask the concierge for a plan first.", code: "no_plan" }, { status: 404 });
  }

  const message = [
    planSummaryText(plan),
    removedExperiencesText(plan, input.removedExperiences),
    removedTransfersText(plan, input.removedTransfers),
    addOnsText(input.addOns),
    input.notes ? `GUEST NOTES\n${input.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const { data: inquiry, error } = await supabaseAdmin
    .from("inquiries")
    .insert([
      {
        name: input.name,
        email: input.email,
        phone: input.phone,
        type: "AI trip plan",
        message,
        check_in: plan.checkin,
        check_out: plan.checkout,
        status: "new",
        currency: "EUR",
        plan,
        planner_session_id: input.sessionId,
        // Only set for French, so an English request is saved as before (the column defaults to 'en').
        ...(input.locale === "fr" ? { locale: "fr" } : {}),
        ...consentRecord(input.locale),
      },
    ])
    .select("id")
    .single();

  if (error || !inquiry) {
    console.error("[planner-enquiry] insert failed:", error?.message);
    return NextResponse.json({ error: "We could not record your request. Please try again.", code: "failed" }, { status: 500 });
  }

  const to = process.env.ENQUIRY_EMAIL?.trim() || SITE_CONFIG.emails.hello;
  const email = await sendEmail({
    to,
    subject: `AI trip plan: ${input.name}, ${plan.checkin} to ${plan.checkout}`,
    replyTo: input.email,
    text: [
      `New trip plan request from the website planner.`,
      ``,
      `Name: ${input.name}`,
      `Email: ${input.email}`,
      `Phone: ${input.phone}`,
      `Inquiry: ${inquiry.id} (in /admin/inquiries)`,
      ...(input.locale === "fr" ? [`Language: French (sent from the French site, reply in French)`] : []),
      ``,
      message,
    ].join("\n"),
  });
  // The inquiry is saved either way, and it is the record; a missed email is
  // logged rather than failing the guest's request.
  if (!email.sent) console.error("[planner-enquiry] email not sent:", email.reason);

  return NextResponse.json({ ok: true }, { status: 201 });
}
