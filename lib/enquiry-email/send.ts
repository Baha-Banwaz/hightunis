// The enquiry routes' one call: send the two emails once the response has
// gone out, and store how they went on the enquiry.
//
// next/server's after() runs the work after the guest has their answer (the
// thank-you page), and Vercel keeps the function alive until it finishes. So
// a slow or failing Resend can never delay or break a form. Server code only.

import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { emailClientFromEnv } from "@/lib/email";
import { SITE_CONFIG, SITE_URL } from "@/lib/site-config";
import { notifyEnquiry, type EmailStatusFields } from "./notify";
import type { Enquiry } from "./messages";

let warnedNoColumns = false;

/** Saves the outcome on the enquiry. Before supabase-phase16-email.sql is run, says so once and moves on. */
async function recordStatus(inquiryId: string, fields: EmailStatusFields): Promise<void> {
  const { error } = await supabaseAdmin.from("inquiries").update(fields).eq("id", inquiryId);
  if (!error) return;
  // 42703: unknown column (Postgres); PGRST204: a column PostgREST does not know.
  if (error.code === "42703" || error.code === "PGRST204") {
    if (!warnedNoColumns) {
      warnedNoColumns = true;
      console.warn("[enquiry-email] inquiries has no email status columns yet (supabase-phase16-email.sql): the status is not stored.");
    }
    return;
  }
  console.error(`[enquiry-email] inquiry ${inquiryId}: could not store the email status: ${error.message}`);
}

/** Sends the team email and the guest confirmation after the response. */
export function emailAfterResponse(enquiry: Enquiry): void {
  after(async () => {
    await notifyEnquiry(enquiry, {
      client: emailClientFromEnv(),
      teamAddress: process.env.ENQUIRY_EMAIL?.trim() || SITE_CONFIG.emails.hello,
      siteUrl: SITE_URL,
      record: recordStatus,
    });
  });
}
