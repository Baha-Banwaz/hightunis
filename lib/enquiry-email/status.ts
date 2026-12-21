// How Admin shows an enquiry's two emails (supabase-phase16-email.sql).
// Pure, so the wording is tested (status.test.ts) and the page stays simple.

export type EmailStatus = "sent" | "failed" | "skipped";

export type EmailStatusRow = {
  team_email_status?: EmailStatus | null;
  guest_email_status?: EmailStatus | null;
  email_error?: string | null;
};

export type EmailChip = { label: string; tone: "neutral" | "warn"; title: string };

const mark = (status: EmailStatus | null | undefined) => (status === "sent" ? "✓" : status === "failed" ? "✗" : "–");

/**
 * The chip for an enquiry, or null for one sent before emails were stored
 * (both columns empty), so older enquiries look as they always did.
 */
export function emailStatusChip(row: EmailStatusRow): EmailChip | null {
  const team = row.team_email_status ?? null;
  const guest = row.guest_email_status ?? null;
  if (!team && !guest) return null;

  if (team === "failed" || guest === "failed") {
    const label = team === "failed" && guest === "failed" ? "Emails failed" : team === "failed" ? "Team email failed" : "Guest email failed";
    return { label, tone: "warn", title: row.email_error?.trim() || "The email could not be sent." };
  }
  if (team === "skipped" && guest === "skipped") {
    return { label: "Email off", tone: "neutral", title: "Not sent: RESEND_API_KEY is not set." };
  }
  if (team === "sent" && guest === "sent") {
    return { label: "Team ✓ Guest ✓", tone: "neutral", title: "Team email and guest confirmation sent" };
  }
  return { label: `Team ${mark(team)} Guest ${mark(guest)}`, tone: "neutral", title: `Team email: ${team ?? "unknown"}. Guest confirmation: ${guest ?? "unknown"}.` };
}
