// The errors /api/inquiries can answer with, in both languages.
//
// The route sends the English text (exactly what it always sent) plus a
// code. The forms on the French site turn the code into French; English
// shows the route's text as before.

import { bilingual } from "../text.ts";
import type { Locale } from "../locales.ts";

export type InquiryErrorCode =
  | "rate_limited"
  | "too_large"
  | "invalid"
  | "check_out"
  | "unknown_hotel"
  | "unknown_property"
  | "unavailable_dates"
  | "failed";

export const INQUIRY_ERRORS = bilingual<Record<InquiryErrorCode, string>>(
  {
    rate_limited: "Too many submissions. Please try again later.",
    too_large: "Request is too large",
    invalid: "Invalid request",
    check_out: "Check-out must be after check-in",
    unknown_hotel: "Unknown hotel",
    unknown_property: "Unknown property",
    unavailable_dates: "Those dates include unavailable nights",
    failed: "We could not record your inquiry. Please try again.",
  },
  {
    rate_limited: "Trop de demandes envoyées. Veuillez réessayer un peu plus tard.",
    too_large: "Votre demande est trop longue. Raccourcissez votre message et réessayez.",
    invalid: "Votre demande n'a pas pu être lue. Veuillez réessayer.",
    check_out: "Le départ doit être après l'arrivée",
    unknown_hotel: "Cet hôtel n'est plus proposé sur le site.",
    unknown_property: "Ce lieu n'est plus proposé sur le site.",
    unavailable_dates: "Ces dates comprennent des nuits indisponibles",
    failed: "Nous n'avons pas pu enregistrer votre demande. Veuillez réessayer.",
  },
);

/**
 * What a form shows when /api/inquiries refuses a request.
 *
 * English: the route's own text, else the form's fallback (as before).
 * French: the code in French; a refused field ("field", with its name) shows
 * that field's French error from the form; anything else, the fallback.
 */
export function inquiryErrorText(
  locale: Locale,
  body: unknown,
  fallback: string,
  fieldErrors: Readonly<Record<string, string>> = {},
): string {
  const data = (body && typeof body === "object" ? body : {}) as { error?: unknown; code?: unknown; field?: unknown };
  if (locale === "en") return typeof data.error === "string" && data.error ? data.error : fallback;
  if (data.code === "field") {
    const field = typeof data.field === "string" ? data.field : "";
    return Object.prototype.hasOwnProperty.call(fieldErrors, field) ? fieldErrors[field]! : fallback;
  }
  const code = typeof data.code === "string" ? data.code : "";
  return Object.prototype.hasOwnProperty.call(INQUIRY_ERRORS.fr, code)
    ? INQUIRY_ERRORS.fr[code as InquiryErrorCode]
    : fallback;
}
