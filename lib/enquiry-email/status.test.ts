import { test } from "node:test";
import assert from "node:assert/strict";
import { emailStatusChip } from "./status.ts";

test("older enquiries (no email columns or empty ones) show no chip", () => {
  assert.equal(emailStatusChip({}), null);
  assert.equal(emailStatusChip({ team_email_status: null, guest_email_status: null }), null);
});

test("both sent", () => {
  assert.deepEqual(emailStatusChip({ team_email_status: "sent", guest_email_status: "sent" }), {
    label: "Team ✓ Guest ✓",
    tone: "neutral",
    title: "Team email and guest confirmation sent",
  });
});

test("a failure is a warning, with the reason on hover", () => {
  assert.deepEqual(emailStatusChip({ team_email_status: "sent", guest_email_status: "failed", email_error: "guest: Resend answered 422" }), {
    label: "Guest email failed",
    tone: "warn",
    title: "guest: Resend answered 422",
  });
  assert.equal(emailStatusChip({ team_email_status: "failed", guest_email_status: "sent" })?.label, "Team email failed");
  assert.equal(emailStatusChip({ team_email_status: "failed", guest_email_status: "failed" })?.label, "Emails failed");
});

test("no key: Email off", () => {
  assert.equal(emailStatusChip({ team_email_status: "skipped", guest_email_status: "skipped" })?.label, "Email off");
});
