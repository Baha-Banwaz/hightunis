import { test } from "node:test";
import assert from "node:assert/strict";
import { notifyEnquiry, type EmailStatusFields, type NotifyDeps } from "./notify.ts";
import { ENQUIRIES } from "./fixtures.ts";
import type { EmailClient, EmailMessage, EmailResult } from "../email.ts";

const ID = ENQUIRIES.hotel.inquiryId;

/** A fake Resend client: records what it was asked to send, answers per recipient. */
function fakeClient(answer: (message: EmailMessage) => EmailResult | Promise<EmailResult>) {
  const sent: EmailMessage[] = [];
  const client: EmailClient = {
    async send(message) {
      sent.push(message);
      return answer(message);
    },
  };
  return { client, sent };
}

function harness(client: EmailClient, record?: NotifyDeps["record"]) {
  const logs: string[] = [];
  const errors: string[] = [];
  const stored: [string, EmailStatusFields][] = [];
  const deps: NotifyDeps = {
    client,
    teamAddress: "hello@hightunis.com",
    siteUrl: "https://www.hightunis.com",
    record:
      record ??
      (async (id, fields) => {
        stored.push([id, fields]);
      }),
    log: { log: (...a: unknown[]) => void logs.push(a.join(" ")), error: (...a: unknown[]) => void errors.push(a.join(" ")) },
  };
  return { deps, logs, errors, stored };
}

test("sends the team email and the guest confirmation, then stores both as sent", async () => {
  const { client, sent } = fakeClient((m) => ({ status: "sent", id: m.to === "hello@hightunis.com" ? "re_team" : "re_guest" }));
  const { deps, logs, errors, stored } = harness(client);
  const fields = await notifyEnquiry(ENQUIRIES.hotel, deps);

  const team = sent.find((m) => m.to === "hello@hightunis.com")!;
  const guest = sent.find((m) => m.to === "jane@example.com")!;
  assert.equal(sent.length, 2);
  assert.equal(team.replyTo, "jane@example.com", "a reply from Zoho goes to the guest");
  assert.equal(team.idempotencyKey, `inquiry-${ID}-team`);
  assert.match(team.subject, /^\[HighTunis\] New enquiry: Dar El Jeld Hotel and Spa – Jane Doe$/);
  assert.ok(team.html && team.text);
  assert.equal(guest.replyTo, "hello@hightunis.com");
  assert.equal(guest.idempotencyKey, `inquiry-${ID}-guest`);
  assert.equal(guest.subject, "We've received your request – HighTunis");

  const expected: EmailStatusFields = {
    team_email_status: "sent",
    team_email_id: "re_team",
    guest_email_status: "sent",
    guest_email_id: "re_guest",
    email_error: null,
  };
  assert.deepEqual(fields, expected);
  assert.deepEqual(stored, [[ID, expected]]);
  assert.deepEqual(logs, [`[enquiry-email] inquiry ${ID}: team sent, guest sent`]);
  assert.deepEqual(errors, []);
});

test("the guest still gets their confirmation when the team email fails, and the failure is stored", async () => {
  const { client } = fakeClient((m) =>
    m.to === "hello@hightunis.com" ? { status: "failed", reason: "Resend answered 500" } : { status: "sent", id: "re_guest" },
  );
  const { deps, errors, stored } = harness(client);
  const fields = await notifyEnquiry(ENQUIRIES.planner, deps);
  assert.equal(fields.team_email_status, "failed");
  assert.equal(fields.guest_email_status, "sent");
  assert.equal(fields.email_error, "team: Resend answered 500");
  assert.equal(stored.length, 1);
  assert.equal(errors.length, 1);
  assert.equal(errors[0], `[enquiry-email] inquiry ${ID}: team failed, guest sent (team: Resend answered 500)`);
  assert.ok(!errors[0].includes("jane@example.com"), "the log names the enquiry, not the person");
});

test("a client that throws counts as failed; nothing reaches the route", async () => {
  const { client } = fakeClient(() => {
    throw new Error("socket hang up for jane@example.com");
  });
  const { deps, stored } = harness(client);
  const fields = await notifyEnquiry(ENQUIRIES.contact, deps);
  assert.equal(fields.team_email_status, "failed");
  assert.equal(fields.guest_email_status, "failed");
  assert.equal(fields.email_error, "team: socket hang up for [address]; guest: socket hang up for [address]");
  assert.equal(stored.length, 1);
});

test("a failed status update is logged and does not throw", async () => {
  const { client } = fakeClient(() => ({ status: "sent", id: "x" }));
  const { deps, errors } = harness(client, async () => {
    throw new Error("database is down");
  });
  const fields = await notifyEnquiry(ENQUIRIES.estate, deps);
  assert.equal(fields.guest_email_status, "sent");
  assert.deepEqual(errors, [`[enquiry-email] inquiry ${ID}: could not store the email status: database is down`]);
});

test("with no key both emails are skipped, stored as skipped, and no line per enquiry is logged", async () => {
  const { client } = fakeClient(() => ({ status: "skipped", reason: "RESEND_API_KEY is not set" }));
  const { deps, logs, errors, stored } = harness(client);
  const fields = await notifyEnquiry(ENQUIRIES.hotel, deps);
  assert.deepEqual(fields, { team_email_status: "skipped", team_email_id: null, guest_email_status: "skipped", guest_email_id: null, email_error: null });
  assert.equal(stored.length, 1);
  assert.deepEqual(logs, []);
  assert.deepEqual(errors, []);
});
