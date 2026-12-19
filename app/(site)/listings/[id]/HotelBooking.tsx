"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import DatePicker from "@/app/components/DatePicker";
import { brandSafe } from "@/app/components/Brand";
import { formatEur, formatEurCents } from "@/app/components/LivePrice";
import { useLocale } from "@/app/components/LocaleProvider";
import { hotelBookPath } from "@/lib/hotels/book-link";
import { dateLocale } from "@/lib/i18n/format";
import { localePath, type Locale } from "@/lib/i18n/locales";
import { inquiryErrorText } from "@/lib/i18n/text/inquiry";
import { BOOKING_TEXT, CONSENT_TEXT, FORM_TEXT } from "@/lib/i18n/text/stay";

// The hotel page's booking panel: dates and guests, the live price for them,
// Book on the white-label site, or ask the concierge instead.
//
// Dynamic text is always one string child (template literals), so a page
// translator can't leave React holding a text node it removed.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[\d\s().-]{8,20}$/;

type Offer = {
  room: string;
  board: string | null;
  totalEur: number;
  payLocallyEur: number;
  refundable: boolean;
  freeCancelUntil: string | null;
};
type Rates = { nights: number; offers: Offer[]; bookingUrl: string | null };
type Search =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; rates: Rates }
  | { status: "error"; message: string };

const noSubscribe = () => () => {};

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function toISODate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** "2026-12-22 12:00:00" (GMT) -> "22 Dec" / "22 déc.". */
function cancelDate(value: string, locale: Locale): string {
  const d = new Date(`${value.replace(" ", "T")}Z`);
  return Number.isNaN(d.getTime())
    ? value.slice(0, 10)
    : d.toLocaleDateString(dateLocale(locale), { day: "numeric", month: "short", timeZone: "UTC" });
}

const labelClass = "text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-2";
const selectClass =
  "bg-transparent border-b border-black pb-3 font-bold uppercase tracking-widest text-sm w-full cursor-pointer";
const fieldClass =
  "bg-transparent border-none font-bold uppercase tracking-widest text-sm placeholder:text-black/60 w-full";
const errorClass = "text-red-700 text-[10px] font-bold uppercase tracking-[2px] mt-2";

export default function HotelBooking({
  hotelId,
  liteapiId,
  hotelName,
  onRequest = false,
}: {
  /** Our hotels.id, for a concierge request. */
  hotelId: string;
  /** Nuitee's id, for prices and the Book link. */
  liteapiId: string;
  hotelName: string;
  /**
   * A villa or private home: Nuitee lists it but can't book it, so there is
   * no live price or Book button, and the concierge request is the panel.
   */
  onRequest?: boolean;
}) {
  const router = useRouter();
  const locale = useLocale();
  const t = BOOKING_TEXT[locale];
  const form = FORM_TEXT[locale];
  const consentText = CONSENT_TEXT[locale];
  const eur = (amount: number) => formatEur(amount, locale);

  // null until the guest picks; until then the same stay as the cards' "from"
  // price, two weeks out for one night. That default only exists in the
  // browser: the HTML is built ahead of time, so "today" on the server can be
  // an earlier day than the guest's.
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [pickedIn, setCheckIn] = useState<Date | null>(null);
  const [pickedOut, setCheckOut] = useState<Date | null>(null);
  const [touched, setTouched] = useState(false);
  const checkIn = touched ? pickedIn : inBrowser ? addDays(new Date(), 14) : null;
  const checkOut = touched ? pickedOut : inBrowser ? addDays(new Date(), 15) : null;
  const [adults, setAdults] = useState(2);
  const [childrenAges, setChildrenAges] = useState<number[]>([]);
  // The last answer, with the stay it is for.
  const [result, setResult] = useState<{ key: string; search: Search } | null>(null);

  const ready = Boolean(checkIn && checkOut && checkOut > checkIn);
  const stayKey = ready ? `${toISODate(checkIn!)}|${toISODate(checkOut!)}|${adults}|${childrenAges.join(",")}` : "";
  const search: Search =
    !stayKey || onRequest ? { status: "idle" } : result?.key === stayKey ? result.search : { status: "loading" };

  useEffect(() => {
    if (!stayKey || onRequest) return;
    const [checkin, checkout, a, kids] = stayKey.split("|");
    const controller = new AbortController();
    const done = (s: Search) => setResult({ key: stayKey, search: s });
    // A short wait, so stepping through the guest count is one search.
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/hotels/${encodeURIComponent(liteapiId)}/rates`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            checkin,
            checkout,
            adults: Number(a),
            childrenAges: kids ? kids.split(",").map(Number) : [],
          }),
          signal: controller.signal,
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) {
          done({ status: "error", message: (locale === "en" && body?.error) || t.unavailable });
          return;
        }
        done({ status: "done", rates: body as Rates });
      } catch {
        if (!controller.signal.aborted) done({ status: "error", message: t.unavailable });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [stayKey, liteapiId, onRequest, locale, t.unavailable]);

  const offers = search.status === "done" ? search.rates.offers : [];
  const best = offers[0] ?? null;
  const refundable = best && !best.refundable ? offers.find((o) => o.refundable) ?? null : null;
  const nights = search.status === "done" ? search.rates.nights : 0;
  const bookingUrl = search.status === "done" ? search.rates.bookingUrl : null;

  // --- the concierge request ---------------------------------------------
  const [askOpen, setAskOpen] = useState(false);
  // On request, the form is the panel: shown from the start, never focused
  // on its own (that would scroll the page on arrival).
  const formShown = onRequest || askOpen;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [company, setCompany] = useState(""); // honeypot
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const submitErrorRef = useRef<HTMLParagraphElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (askOpen) firstFieldRef.current?.focus();
  }, [askOpen]);

  const FIELD_ORDER = ["checkIn", "checkOut", "name", "email", "phone", "consent"];

  const validate = () => {
    const next: Record<string, string> = {};
    if (!checkIn) next.checkIn = form.errors.checkIn;
    if (!checkOut) next.checkOut = form.errors.checkOut;
    if (checkIn && checkOut && checkOut <= checkIn) next.checkOut = form.errors.checkOutAfter;
    if (!name.trim()) next.name = form.errors.name;
    if (!EMAIL_RE.test(email.trim())) next.email = form.errors.email;
    const digits = phone.replace(/[^\d]/g, "");
    if (!PHONE_RE.test(phone.trim()) || digits.length < 8 || digits.length > 15) {
      next.phone = form.errors.phone;
    }
    if (!consent) next.consent = form.errors.consent;
    setErrors(next);
    return next;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    if (Object.keys(found).length > 0) {
      const first = FIELD_ORDER.find((f) => found[f]);
      if (first) document.getElementById(`hotel-${first}`)?.focus();
      return;
    }
    setSubmitting(true);
    const res = await fetch("/api/inquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "hotel",
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        hotelId,
        checkIn: toISODate(checkIn!),
        checkOut: toISODate(checkOut!),
        adults,
        childrenAges,
        message: message.trim(),
        consent,
        company,
        locale,
      }),
    }).catch(() => null);
    if (res?.ok) {
      router.push(localePath(locale, "/thank-you"));
      return;
    }
    setSubmitting(false);
    const body = await res?.json().catch(() => null);
    setErrors({ submit: inquiryErrorText(locale, body, form.errors.generic, form.errors) });
    submitErrorRef.current?.focus();
  };

  return (
    <div className="sticky top-32 border-2 border-black p-8 md:p-10 bg-white flex flex-col">
      <h2 className="text-3xl font-black uppercase tracking-tighter mb-8 border-b-2 border-black pb-4">{t.yourStay}</h2>

      <div className="flex flex-col space-y-6 mb-8">
        <div className="flex flex-col">
          <DatePicker
            id="hotel-checkIn"
            label={form.checkIn}
            invalid={Boolean(errors.checkIn)}
            describedBy={errors.checkIn ? "hotel-checkIn-error" : undefined}
            value={checkIn}
            onChange={(d) => {
              setTouched(true);
              setCheckIn(d);
              setCheckOut(!checkOut || checkOut <= d ? addDays(d, 1) : checkOut);
              setErrors((p) => ({ ...p, checkIn: "" }));
            }}
          />
          {errors.checkIn && <p id="hotel-checkIn-error" className={errorClass}>{errors.checkIn}</p>}
        </div>
        <div className="flex flex-col">
          <DatePicker
            id="hotel-checkOut"
            label={form.checkOut}
            invalid={Boolean(errors.checkOut)}
            describedBy={errors.checkOut ? "hotel-checkOut-error" : undefined}
            value={checkOut}
            onChange={(d) => {
              setTouched(true);
              setCheckIn(checkIn);
              setCheckOut(d);
              setErrors((p) => ({ ...p, checkOut: "" }));
            }}
            minDate={checkIn ? addDays(checkIn, 1) : null}
          />
          {errors.checkOut && <p id="hotel-checkOut-error" className={errorClass}>{errors.checkOut}</p>}
        </div>

        <div className="grid grid-cols-2 gap-6">
          <label className="flex flex-col">
            <span className={labelClass}>{t.adults}</span>
            <select value={adults} onChange={(e) => setAdults(Number(e.target.value))} className={selectClass}>
              {Array.from({ length: 8 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {String(n)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col">
            <span className={labelClass}>{t.children}</span>
            <select
              value={childrenAges.length}
              onChange={(e) => {
                const count = Number(e.target.value);
                setChildrenAges((ages) => Array.from({ length: count }, (_, i) => ages[i] ?? 8));
              }}
              className={selectClass}
            >
              {Array.from({ length: 7 }, (_, i) => i).map((n) => (
                <option key={n} value={n}>
                  {String(n)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {childrenAges.length > 0 && (
          <div className="grid grid-cols-3 gap-4">
            {childrenAges.map((age, i) => (
              <label key={i} className="flex flex-col">
                <span className={labelClass}>{t.childAge(i + 1)}</span>
                <select
                  value={age}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    setChildrenAges((ages) => ages.map((a, j) => (j === i ? value : a)));
                  }}
                  className={selectClass}
                >
                  {Array.from({ length: 18 }, (_, n) => n).map((n) => (
                    <option key={n} value={n}>
                      {String(n)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}
      </div>

      {onRequest ? (
        <div className="border-t-2 border-black pt-6 flex flex-col gap-3">
          <span className="text-3xl font-black tracking-tighter">{t.priceOnRequest}</span>
          <p className="text-xs font-medium leading-[1.7] text-black/70">
            {brandSafe(t.onRequestNote)}
          </p>
        </div>
      ) : (
      <>
      {/* The live price. aria-live, so a screen reader hears it change. */}
      <div aria-live="polite" className="border-t-2 border-black pt-6 mb-6 min-h-[8.5rem]">
        {search.status === "loading" && (
          <div className="flex flex-col gap-3" aria-label={t.checking}>
            <span className="h-8 w-40 bg-black/10 animate-pulse" />
            <span className="h-3 w-56 bg-black/10 animate-pulse" />
            <span className="h-3 w-44 bg-black/10 animate-pulse" />
          </div>
        )}
        {search.status === "idle" && (
          <p className="text-[10px] font-bold uppercase tracking-[2px] text-black/60">{t.pickDates}</p>
        )}
        {search.status === "error" && (
          <p className="text-[11px] font-bold uppercase tracking-[2px] text-black/70">{search.message}</p>
        )}
        {search.status === "done" && !best && (
          <p className="text-[11px] font-bold uppercase tracking-[2px] text-black/70">
            {t.noRooms}
          </p>
        )}
        {best && (
          <div className="flex flex-col gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[3px] text-black/60">
              {t.nightsFrom(nights)}
            </span>
            <span className="text-4xl font-black tracking-tighter">{eur(best.totalEur)}</span>
            {nights > 1 && (
              <span className="text-xs font-bold tracking-widest text-black/60">
                {t.perNight(eur(best.totalEur / nights))}
              </span>
            )}
            <span className="text-xs font-bold uppercase tracking-widest mt-2">
              {best.board ? `${best.room} · ${best.board}` : best.room}
            </span>
            <span className="text-xs font-bold uppercase tracking-widest text-black/60">
              {best.refundable
                ? best.freeCancelUntil
                  ? t.freeCancelUntil(cancelDate(best.freeCancelUntil, locale))
                  : t.refundable
                : t.nonRefundable}
            </span>
            {refundable && (
              <span className="text-xs font-bold uppercase tracking-widest text-black/60">
                {t.freeCancelFrom(eur(refundable.totalEur))}
              </span>
            )}
            {best.payLocallyEur > 0 && (
              <span className="text-[11px] font-medium text-black/60">
                {t.localTaxes(formatEurCents(best.payLocallyEur, locale))}
              </span>
            )}
          </div>
        )}
      </div>

      {bookingUrl && best && checkIn && checkOut && (
        <a
          // Straight to the checkout for the offer priced above, not the
          // hotel's full room list.
          href={hotelBookPath(
            liteapiId,
            { checkin: toISODate(checkIn), checkout: toISODate(checkOut), adults, childrenAges },
            { room: best.room, board: best.board, refundable: best.refundable },
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-center gap-3 bg-black text-white text-[10px] font-bold uppercase tracking-[3px] py-6 hover:bg-black/80 transition-colors"
        >
          {t.book}
          <ArrowUpRight size={14} aria-hidden />
          <span className="sr-only">{t.opensPartner}</span>
        </a>
      )}

      <button
        type="button"
        onClick={() => setAskOpen((v) => !v)}
        aria-expanded={askOpen}
        aria-controls="hotel-concierge"
        className={`w-full mt-4 text-[10px] font-bold uppercase tracking-[3px] py-5 transition-colors border-2 border-black ${
          bookingUrl && best ? "bg-white text-black hover:bg-black/5" : "bg-black text-white hover:bg-black/80"
        }`}
      >
        {askOpen ? t.closeRequest : t.ask}
      </button>
      </>
      )}

      {formShown && (
        <form id="hotel-concierge" onSubmit={submit} noValidate aria-label={t.askAbout(hotelName)} className="flex flex-col mt-8">
          {!onRequest && (
            <p className="text-xs font-medium leading-[1.7] text-black/70 mb-6">
              {brandSafe(t.askNote)}
            </p>
          )}
          <div className="flex flex-col space-y-6 mb-8">
            <div className="flex flex-col border-b border-black pb-4">
              <label htmlFor="hotel-name" className={labelClass}>{form.fullName}</label>
              <input
                ref={firstFieldRef}
                id="hotel-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => { setName(e.target.value); setErrors((p) => ({ ...p, name: "" })); }}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "hotel-name-error" : undefined}
                placeholder={form.yourName}
                className={fieldClass}
              />
              {errors.name && <p id="hotel-name-error" className={errorClass}>{errors.name}</p>}
            </div>
            <div className="flex flex-col border-b border-black pb-4">
              <label htmlFor="hotel-email" className={labelClass}>{form.email}</label>
              <input
                id="hotel-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setErrors((p) => ({ ...p, email: "" })); }}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "hotel-email-error" : undefined}
                placeholder="name@email.com"
                className={fieldClass}
              />
              {errors.email && <p id="hotel-email-error" className={errorClass}>{errors.email}</p>}
            </div>
            <div className="flex flex-col border-b border-black pb-4">
              <label htmlFor="hotel-phone" className={labelClass}>{form.phone}</label>
              <input
                id="hotel-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setErrors((p) => ({ ...p, phone: "" })); }}
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? "hotel-phone-error" : undefined}
                placeholder="+216 12 345 678"
                className={fieldClass}
              />
              {errors.phone && <p id="hotel-phone-error" className={errorClass}>{errors.phone}</p>}
            </div>
            <div className="flex flex-col border-b border-black pb-4">
              <label htmlFor="hotel-message" className={labelClass}>{form.messageOptional}</label>
              <textarea
                id="hotel-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t.messagePlaceholder}
                rows={3}
                className={`${fieldClass} resize-none normal-case`}
              />
            </div>
          </div>

          <div className="flex flex-col mb-6">
            <label htmlFor="hotel-consent" className="flex items-start gap-3 cursor-pointer">
              <input
                id="hotel-consent"
                type="checkbox"
                checked={consent}
                onChange={(e) => { setConsent(e.target.checked); setErrors((p) => ({ ...p, consent: "" })); }}
                aria-invalid={Boolean(errors.consent)}
                aria-describedby={errors.consent ? "hotel-consent-error" : undefined}
                className="mt-0.5 w-4 h-4 shrink-0 accent-black cursor-pointer"
              />
              <span className="text-[10px] font-bold uppercase tracking-[1.5px] leading-[1.7] text-black/70">
                {brandSafe(consentText.lead)} {consentText.and}{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  hrefLang={locale === "en" ? undefined : "en"}
                  className="border-b border-black text-black hover:opacity-50 transition-opacity"
                >
                  {consentText.link}
                </Link>
                {consentText.after}
              </span>
            </label>
            {errors.consent && <p id="hotel-consent-error" className={errorClass}>{errors.consent}</p>}
          </div>

          {/* Honeypot: off-screen, not announced, never focusable. */}
          <div aria-hidden="true" className="absolute left-[-9999px] top-auto w-px h-px overflow-hidden">
            <label htmlFor="hotel-company">Company</label>
            <input
              id="hotel-company"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>

          {errors.submit && (
            <p ref={submitErrorRef} tabIndex={-1} role="alert" className={`${errorClass} mb-4`}>
              {errors.submit}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-black text-white text-[10px] font-bold uppercase tracking-[3px] py-6 hover:bg-black/80 transition-colors disabled:opacity-40"
          >
            {submitting ? form.sending : t.send}
          </button>
        </form>
      )}
    </div>
  );
}
