// Sends an enquiry's two emails and reports how they went.
//
// Runs after the guest already has their thank-you page (see send.ts), so
// nothing here can slow down or break the form. The two emails are
// independent: the guest still gets their confirmation if the team email
// fails, and the other way round. Nothing here throws.
//
// The log names the enquiry by its id only, never by a person's address.

import { redactAddresses, type EmailClient, type EmailMessage, type EmailResult } from "../email.ts";
import { SITE_CONFIG } from "../site-config.ts";
import { guestEmail, teamEmail, type Enquiry } from "./messages.ts";

/** The columns of public.inquiries the outcome is stored in (supabase-phase16-email.sql). */
export type EmailStatusFields = {
  team_email_status: EmailResult["status"];
  team_email_id: string | null;
  guest_email_status: EmailResult["status"];
  guest_email_id: string | null;
  email_error: string | null;
};

export type NotifyDeps = {
  client: EmailClient;
  /** Where the team email goes: ENQUIRY_EMAIL, or hello@hightunis.com. */
  teamAddress: string;
  /** For the "Open in Admin" link. */
  siteUrl: string;
  /** Stores the outcome on the enquiry. May fail; the failure is logged. */
  record: (inquiryId: string, fields: EmailStatusFields) => Promise<void>;
  log?: Pick<Console, "log" | "error">;
};

async function safeSend(client: EmailClient, message: EmailMessage): Promise<EmailResult> {
  try {
    return await client.send(message);
  } catch (err) {
    return { status: "failed", reason: redactAddresses(err instanceof Error ? err.message : "send failed").slice(0, 300) };
  }
}

export async function notifyEnquiry(enquiry: Enquiry, deps: NotifyDeps): Promise<EmailStatusFields> {
  const log = deps.log ?? console;
  const id = enquiry.inquiryId;

  let team: EmailResult;
  let guest: EmailResult;
  try {
    const teamMessage = teamEmail(enquiry, deps.siteUrl);
    const guestMessage = guestEmail(enquiry);
    [team, guest] = await Promise.all([
      safeSend(deps.client, { to: deps.teamAddress, ...teamMessage, replyTo: enquiry.email, idempotencyKey: `inquiry-${id}-team` }),
      safeSend(deps.client, { to: enquiry.email, ...guestMessage, replyTo: SITE_CONFIG.emails.hello, idempotencyKey: `inquiry-${id}-guest` }),
    ]);
  } catch (err) {
    // Building a message failed: a bug, not a mail problem. Record it like one.
    const reason = redactAddresses(err instanceof Error ? err.message : "could not build the email").slice(0, 300);
    team = guest = { status: "failed", reason };
  }

  const errors = [
    team.status === "failed" ? `team: ${team.reason}` : "",
    guest.status === "failed" ? `guest: ${guest.reason}` : "",
  ].filter(Boolean);
  const fields: EmailStatusFields = {
    team_email_status: team.status,
    team_email_id: team.status === "sent" ? team.id : null,
    guest_email_status: guest.status,
    guest_email_id: guest.status === "sent" ? guest.id : null,
    email_error: errors.length ? errors.join("; ").slice(0, 600) : null,
  };

  const summary = `[enquiry-email] inquiry ${id}: team ${team.status}, guest ${guest.status}`;
  if (fields.email_error) log.error(`${summary} (${fields.email_error})`);
  // With no key, the client has already said so once; no line per enquiry.
  else if (team.status !== "skipped" || guest.status !== "skipped") log.log(summary);

  try {
    await deps.record(id, fields);
  } catch (err) {
    log.error(`[enquiry-email] inquiry ${id}: could not store the email status:`, err instanceof Error ? err.message : err);
  }
  return fields;
}
