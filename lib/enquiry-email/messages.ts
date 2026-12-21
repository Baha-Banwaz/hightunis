// The two emails each new enquiry sends: one to the team, one to the guest.
//
// Pure (no network, no database), so both are tested as plain functions and
// shown as pictures before anyone receives one (messages.test.ts).
//
// The team email is in English and holds everything the guest sent, with
// Reply-To set to the guest. The guest email is short, in the language of the
// page they used, and repeats only what we know is safe to send to an
// address anyone could have typed: the stay or plan they asked about, the
// dates and the party. Never their message, and never a name or subject that
// looks like a link (see safeLine), so the form cannot be used to send
// someone else a message from our address.

import type { Locale } from "../i18n/locales.ts";
import { ENQUIRY_TEXT } from "../i18n/text/planner.ts";
import type { Plan, TransportAddOn } from "../planner/types.ts";

/** The HighTunis logo, from the live site (the user chose this file). */
export const LOGO_URL = "https://www.hightunis.com/icons/icon-192.png";

type EnquiryBase = {
  inquiryId: string;
  locale: Locale;
  name: string;
  email: string;
  phone?: string | null;
};

export type EnquiryDetails =
  /** The contact form. subject is what the guest typed (or the service the page prefilled). */
  | { kind: "contact"; subject: string; message: string }
  /** The concierge request on a stay page (a Nuitee hotel). */
  | {
      kind: "hotel";
      stayName: string;
      partnerRef: string | null;
      checkIn: string;
      checkOut: string;
      adults: number;
      childrenAges: number[];
      message?: string;
    }
  /** The booking form on one of our own estates. */
  | { kind: "estate"; stayName: string; checkIn: string; checkOut: string; message?: string }
  /** "Request this plan" in the AI trip planner. details is the text stored on the enquiry. */
  | {
      kind: "planner";
      plan: Plan;
      details: string;
      removedExperiences: string[];
      removedTransfers: string[];
      addOns: TransportAddOn[];
    };

export type Enquiry = EnquiryBase & EnquiryDetails;

export type BuiltEmail = { subject: string; text: string; html: string };

// --- small helpers ------------------------------------------------------------

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** One line: no line breaks or tabs (a subject is a mail header), spaces collapsed, cut to max. */
export function oneLine(text: string, max: number): string {
  const line = text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

/**
 * Typed text we may repeat to the guest, or null. Anything with a link, an
 * address or a domain in it ("cheap-pills.example") is left out, as is
 * anything long: mail apps turn those into links, and a stranger's words
 * would then arrive from hello@hightunis.com.
 */
export function safeLine(text: string | null | undefined, max = 80): string | null {
  if (!text) return null;
  const line = oneLine(text, 1000);
  if (!line || line.length > max) return null;
  if (/https?:|www\.|@|:\/\/|[\p{L}\p{N}-]\.[\p{L}]{2,}/iu.test(line)) return null;
  return line;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function isoDate(iso: string): Date | null {
  const d = new Date(`${iso}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(d.getTime()) ? d : null;
}

export function nightsBetween(checkIn: string, checkOut: string): number | null {
  const a = isoDate(checkIn);
  const b = isoDate(checkOut);
  if (!a || !b) return null;
  const n = Math.round((b.getTime() - a.getTime()) / DAY_MS);
  return n > 0 ? n : null;
}

const intlOf = (locale: Locale) => (locale === "fr" ? "fr-FR" : "en-GB");

/** "Mon 12 May 2027", "lun. 12 mai 2027"; without the year when asked. */
function day(locale: Locale, iso: string, withYear = true): string {
  const d = isoDate(iso);
  if (!d) return iso;
  // Weekday and date apart: en-GB puts a comma between them once there is a year.
  const weekday = new Intl.DateTimeFormat(intlOf(locale), { weekday: "short", timeZone: "UTC" }).format(d);
  const date = new Intl.DateTimeFormat(intlOf(locale), {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(d);
  return `${weekday} ${date}`;
}

/** "Mon 12 May – Sat 17 May 2027 (5 nights)". */
function dateRange(locale: Locale, checkIn: string, checkOut: string): string {
  const sameYear = checkIn.slice(0, 4) === checkOut.slice(0, 4);
  const nights = nightsBetween(checkIn, checkOut);
  const count = nights ? ` (${nights} ${locale === "fr" ? (nights === 1 ? "nuit" : "nuits") : nights === 1 ? "night" : "nights"})` : "";
  return `${day(locale, checkIn, !sameYear)} – ${day(locale, checkOut)}${count}`;
}

const list = (locale: Locale, items: string[]) =>
  new Intl.ListFormat(locale === "fr" ? "fr" : "en", { type: "conjunction" }).format(items);

/** "2 adults, 1 child (age 7)", "2 adultes, 2 enfants (4 et 7 ans)". */
export function partyText(locale: Locale, adults: number, childrenAges: number[]): string {
  const c = childrenAges.length;
  if (locale === "fr") {
    const ages = childrenAges.map((a) => (a === 0 ? "moins d'1 an" : `${a} an${a === 1 ? "" : "s"}`));
    return `${adults} adulte${adults === 1 ? "" : "s"}${c ? `, ${c} enfant${c === 1 ? "" : "s"} (${list("fr", ages)})` : ""}`;
  }
  const ages = childrenAges.map((a) => (a === 0 ? "under 1" : String(a)));
  return `${adults} adult${adults === 1 ? "" : "s"}${c ? `, ${c} ${c === 1 ? "child" : "children"} (${c === 1 ? "age" : "ages"} ${list("en", ages)})` : ""}`;
}

// --- layout -------------------------------------------------------------------

const FONT = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const INK = "#111111";
const MUTED = "#6b6b6b";
const ACCENT = "#A8874E";

/** Text with its line breaks kept, escaped. */
const paragraphHtml = (text: string) => escapeHtml(text).replace(/\r?\n/g, "<br>");

/** A whole email: one white card on a light grey page, tables only, inline styles only (mail apps drop the rest). */
function documentHtml(options: { lang: Locale; title: string; preheader: string; body: string }): string {
  return `<!DOCTYPE html>
<html lang="${options.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:0;background:#f2f2f2;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(options.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f2f2;">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:16px;">
${options.body}
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** Label and value rows, for both emails. */
function rowsHtml(rows: [label: string, value: string][]): string {
  return rows
    .map(
      ([label, value]) =>
        `<tr><td valign="top" style="padding:6px 16px 6px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${MUTED};white-space:nowrap;">${escapeHtml(label)}</td>` +
        `<td valign="top" style="padding:6px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${INK};">${paragraphHtml(value)}</td></tr>`,
    )
    .join("\n");
}

const rowsText = (rows: [string, string][], separator: string) => rows.map(([label, value]) => `${label}${separator}${value}`).join("\n");

// --- the team email -----------------------------------------------------------

const KIND_EN: Record<EnquiryDetails["kind"], string> = {
  contact: "Contact form",
  hotel: "Stay request",
  estate: "Estate booking request",
  planner: "AI trip planner",
};

/** What the enquiry is about, for the team's subject line. */
function teamLabel(enquiry: Enquiry): string {
  switch (enquiry.kind) {
    case "contact":
      return oneLine(enquiry.subject, 80) || "Contact form";
    case "hotel":
    case "estate":
      return oneLine(enquiry.stayName, 80);
    case "planner":
      return "AI trip plan";
  }
}

export function adminLink(siteUrl: string, inquiryId: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/admin/inquiries?id=${encodeURIComponent(inquiryId)}`;
}

/**
 * The email to hello@hightunis.com: every field, the guest's own message,
 * the full plan for a planner request, and a link to the enquiry in Admin.
 * The caller sets Reply-To to the guest, so a reply in Zoho goes to them.
 */
export function teamEmail(enquiry: Enquiry, siteUrl: string): BuiltEmail {
  const fr = enquiry.locale === "fr";
  const name = oneLine(enquiry.name, 80);
  const subject = `[HighTunis] New enquiry: ${teamLabel(enquiry)} – ${name}${fr ? " [FR]" : ""}`;

  const rows: [string, string][] = [
    ["Name", name],
    ["Email", enquiry.email],
  ];
  if (enquiry.phone) rows.push(["Phone", enquiry.phone]);
  rows.push(["Language", fr ? "French (sent from the French site: please reply in French)" : "English"]);

  let message = "";
  let messageLabel = "Message";
  switch (enquiry.kind) {
    case "contact":
      rows.push(["Subject", oneLine(enquiry.subject, 200) || "(none)"]);
      message = enquiry.message;
      break;
    case "hotel":
      rows.push(["Stay", `${enquiry.stayName}${enquiry.partnerRef ? ` (Nuitee ${enquiry.partnerRef})` : ""}`]);
      rows.push(["Dates", dateRange("en", enquiry.checkIn, enquiry.checkOut)]);
      rows.push(["Guests", partyText("en", enquiry.adults, enquiry.childrenAges)]);
      message = enquiry.message ?? "";
      break;
    case "estate":
      rows.push(["Estate", enquiry.stayName]);
      rows.push(["Dates", dateRange("en", enquiry.checkIn, enquiry.checkOut)]);
      message = enquiry.message ?? "";
      break;
    case "planner":
      rows.push(["Dates", dateRange("en", enquiry.plan.checkin, enquiry.plan.checkout)]);
      rows.push(["Guests", partyText("en", enquiry.plan.adults, enquiry.plan.childrenAges)]);
      message = enquiry.details;
      messageLabel = "The plan";
      break;
  }
  const link = adminLink(siteUrl, enquiry.inquiryId);
  const kind = KIND_EN[enquiry.kind];

  const text = [
    `New enquiry from hightunis.com: ${kind}`,
    "",
    rowsText(rows, ": "),
    ...(message.trim() ? ["", `${messageLabel}:`, message.trim()] : []),
    "",
    `Open in Admin: ${link}`,
    "",
    `Reply to this email to answer ${name} directly.`,
  ].join("\n");

  const body = `
<tr><td style="padding:28px 32px 0;font-family:${FONT};">
<p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:${ACCENT};">${escapeHtml(kind)}${fr ? " · FR" : ""}</p>
<h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;font-weight:600;color:${INK};">New enquiry: ${escapeHtml(teamLabel(enquiry))}</h1>
</td></tr>
<tr><td style="padding:20px 32px 0;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
${rowsHtml(rows)}
</table>
</td></tr>
${
  message.trim()
    ? `<tr><td style="padding:20px 32px 0;font-family:${FONT};">
<p style="margin:0 0 8px;font-size:14px;color:${MUTED};">${escapeHtml(messageLabel)}</p>
<div style="padding:16px;background:#f7f5f0;border-radius:10px;font-size:14px;line-height:1.6;color:${INK};white-space:pre-wrap;word-break:break-word;">${escapeHtml(message.trim())}</div>
</td></tr>`
    : ""
}
<tr><td style="padding:24px 32px 0;font-family:${FONT};">
<a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:${INK};color:#ffffff;border-radius:999px;font-size:14px;font-weight:600;text-decoration:none;">Open in Admin</a>
</td></tr>
<tr><td style="padding:20px 32px 28px;font-family:${FONT};font-size:13px;line-height:1.5;color:${MUTED};">
Reply to this email to answer ${escapeHtml(name)} directly.
</td></tr>`;

  return { subject, text, html: documentHtml({ lang: "en", title: subject, preheader: `${kind}: ${name}`, body }) };
}

// --- the guest email ----------------------------------------------------------

const GUEST_TEXT = {
  en: {
    subject: "We've received your request – HighTunis",
    preheader: "A member of our team will reply to you personally, usually within a day.",
    hello: (name: string | null) => (name ? `Hello ${name},` : "Hello,"),
    thanks:
      "Thank you for your request. It has reached our team, and one of us will reply to you personally, usually within a day.",
    nothingBooked: "Nothing is booked or charged until we confirm it with you in writing.",
    yourRequest: "Your request",
    addMore: "To add anything, simply reply to this email.",
    why: "You are receiving this email because you sent a request on hightunis.com.",
    separator: ": ",
    labels: {
      subject: "Subject",
      message: "Your message to HighTunis",
      stay: "Stay",
      estate: "Estate",
      dates: "Dates",
      guests: "Guests",
      trip: "Trip",
      stays: "Stays",
      experiences: "Experiences",
      transfers: "Transfers",
      addOns: "Transport add-ons",
    },
    from: "from",
  },
  fr: {
    subject: "Nous avons bien reçu votre demande – HighTunis",
    preheader: "Un membre de notre équipe vous répondra personnellement, généralement sous 24 heures.",
    hello: (name: string | null) => (name ? `Bonjour ${name},` : "Bonjour,"),
    thanks:
      "Merci pour votre demande. Elle est bien arrivée, et un membre de notre équipe vous répondra personnellement, généralement sous 24 heures.",
    nothingBooked: "Rien n'est réservé ni débité tant que nous ne vous l'avons pas confirmé par écrit.",
    yourRequest: "Votre demande",
    addMore: "Pour ajouter une précision, répondez simplement à cet e-mail.",
    why: "Vous recevez cet e-mail parce que vous avez envoyé une demande sur hightunis.com.",
    separator: " : ",
    labels: {
      subject: "Objet",
      message: "Votre message à HighTunis",
      stay: "Séjour",
      estate: "Domaine",
      dates: "Dates",
      guests: "Voyageurs",
      trip: "Voyage",
      stays: "Hébergements",
      experiences: "Activités",
      transfers: "Transferts",
      addOns: "Transports ajoutés",
    },
    from: "à partir du",
  },
} as const;

type SummaryItem = { label: string; value: string } | { label: string; items: string[] };

/** What the guest asked for, without anything they typed themselves (except a safe contact subject). */
export function guestSummary(enquiry: Enquiry): SummaryItem[] {
  const locale = enquiry.locale;
  const t = GUEST_TEXT[locale].labels;
  switch (enquiry.kind) {
    case "contact": {
      const subject = safeLine(enquiry.subject);
      return [subject ? { label: t.subject, value: subject } : { label: t.message, items: [] }];
    }
    case "hotel":
      return [
        { label: t.stay, value: oneLine(enquiry.stayName, 120) },
        { label: t.dates, value: dateRange(locale, enquiry.checkIn, enquiry.checkOut) },
        { label: t.guests, value: partyText(locale, enquiry.adults, enquiry.childrenAges) },
      ];
    case "estate":
      return [
        { label: t.estate, value: oneLine(enquiry.stayName, 120) },
        { label: t.dates, value: dateRange(locale, enquiry.checkIn, enquiry.checkOut) },
      ];
    case "planner": {
      const plan = enquiry.plan;
      const removedExperiences = new Set(enquiry.removedExperiences);
      const removedTransfers = new Set(enquiry.removedTransfers);
      const nights = (n: number) => (locale === "fr" ? `${n} nuit${n === 1 ? "" : "s"}` : `${n} night${n === 1 ? "" : "s"}`);
      const items: SummaryItem[] = [
        { label: t.trip, value: dateRange(locale, plan.checkin, plan.checkout) },
        { label: t.guests, value: partyText(locale, plan.adults, plan.childrenAges) },
      ];
      const stays = plan.stays.map(
        (s) =>
          `${oneLine(s.name, 120)}, ${oneLine(s.destination, 60)}${GUEST_TEXT[locale].separator}${nights(s.nights)} ${GUEST_TEXT[locale].from} ${day(locale, s.checkin, false)}`,
      );
      const experiences = plan.experiences
        .filter((e) => !removedExperiences.has(e.ref))
        .map((e) => `${oneLine(e.title, 160)}${e.date ? `, ${day(locale, e.date, false)}` : ""}`);
      const transfers = plan.transfers
        .filter((tr) => !removedTransfers.has(tr.ref))
        .map((tr) => `${oneLine(tr.from, 60)} → ${oneLine(tr.to, 60)}${tr.date ? `, ${day(locale, tr.date, false)}` : ""}`);
      const addOns = [...enquiry.addOns]
        .sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))
        .map((a) => `${ENQUIRY_TEXT[locale].addOn[a.kind]}, ${day(locale, a.date, false)}`);
      if (stays.length) items.push({ label: t.stays, items: stays });
      if (experiences.length) items.push({ label: t.experiences, items: experiences });
      if (transfers.length) items.push({ label: t.transfers, items: transfers });
      if (addOns.length) items.push({ label: t.addOns, items: addOns });
      return items;
    }
  }
}

/**
 * The confirmation to the guest, in the language of the page they used:
 * we have it, a person will reply (usually within a day), nothing is booked
 * or charged until we confirm in writing, and what they asked for.
 * From and Reply-To are hello@hightunis.com.
 */
export function guestEmail(enquiry: Enquiry): BuiltEmail {
  const t = GUEST_TEXT[enquiry.locale];
  const name = safeLine(enquiry.name, 60);
  const summary = guestSummary(enquiry);

  const summaryText = summary
    .map((item) =>
      "value" in item
        ? `${item.label}${t.separator}${item.value}`
        : [item.items.length ? `${item.label}${t.separator.trimEnd()}` : item.label, ...item.items.map((line) => `- ${line}`)].join("\n"),
    )
    .join("\n");

  const text = [
    t.hello(name),
    "",
    t.thanks,
    "",
    t.nothingBooked,
    "",
    `${t.yourRequest}${t.separator.trimEnd()}`,
    summaryText,
    "",
    t.addMore,
    "",
    "HighTunis",
    "hello@hightunis.com · www.hightunis.com",
    "",
    t.why,
  ].join("\n");

  const summaryHtml = summary
    .map((item) =>
      "value" in item
        ? `<tr><td valign="top" style="padding:4px 16px 4px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${MUTED};white-space:nowrap;">${escapeHtml(item.label)}</td>` +
          `<td valign="top" style="padding:4px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${INK};">${escapeHtml(item.value)}</td></tr>`
        : `<tr><td colspan="2" style="padding:${item.items.length ? "10px 0 2px" : "4px 0"};font-family:${FONT};font-size:14px;line-height:1.5;color:${item.items.length ? MUTED : INK};">${escapeHtml(item.label)}</td></tr>` +
          item.items
            .map((line) => `<tr><td colspan="2" style="padding:2px 0 2px 12px;font-family:${FONT};font-size:14px;line-height:1.5;color:${INK};">${escapeHtml(line)}</td></tr>`)
            .join(""),
    )
    .join("\n");

  const p = (html: string, extra = "") =>
    `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:1.6;color:${INK};${extra}">${html}</p>`;

  const body = `
<tr><td style="padding:32px 32px 0;">
<img src="${LOGO_URL}" width="48" height="48" alt="HighTunis" style="display:block;width:48px;height:48px;border:0;border-radius:12px;">
</td></tr>
<tr><td style="padding:24px 32px 0;">
${p(escapeHtml(t.hello(name)))}
${p(escapeHtml(t.thanks))}
${p(escapeHtml(t.nothingBooked), "font-weight:600;")}
</td></tr>
<tr><td style="padding:0 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7f5f0;border-radius:12px;">
<tr><td style="padding:18px 20px;">
<p style="margin:0 0 8px;font-family:${FONT};font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:${ACCENT};">${escapeHtml(t.yourRequest)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
${summaryHtml}
</table>
</td></tr>
</table>
</td></tr>
<tr><td style="padding:24px 32px 0;">
${p(escapeHtml(t.addMore))}
${p("HighTunis", "margin:0;font-weight:600;")}
</td></tr>
<tr><td style="padding:24px 32px 32px;font-family:${FONT};font-size:12px;line-height:1.6;color:${MUTED};">
<a href="mailto:hello@hightunis.com" style="color:${MUTED};">hello@hightunis.com</a> · <a href="https://www.hightunis.com${enquiry.locale === "fr" ? "/fr" : ""}" style="color:${MUTED};">www.hightunis.com</a><br>
${escapeHtml(t.why)}
</td></tr>`;

  return { subject: t.subject, text, html: documentHtml({ lang: enquiry.locale, title: t.subject, preheader: t.preheader, body }) };
}
