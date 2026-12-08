// Outgoing email, through Resend's HTTP API (no SDK: one POST is all we need).
//
// Optional by design. Without RESEND_API_KEY nothing is sent and the caller
// is told so; the enquiry is still in the admin inbox, which is the record.

if (typeof window !== "undefined") {
  throw new Error("lib/email.ts holds the Resend key and must only be used in server code.");
}

const RESEND_URL = "https://api.resend.com/emails";

export type EmailResult = { sent: true } | { sent: false; reason: string };

export async function sendEmail(message: {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}): Promise<EmailResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return { sent: false, reason: "RESEND_API_KEY is not set" };

  // The sender's domain must be verified in Resend.
  const from = process.env.RESEND_FROM?.trim() || "HighTunis Planner <planner@hightunis.com>";
  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { sent: false, reason: `Resend answered ${res.status}` };
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : "send failed" };
  }
}
