"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { CONTACT_CONSENT_TEXT } from "@/lib/consent";
import { TRANSPORT_ADD_ONS, type ExperienceLine, type TransferLine, type TransportAddOn } from "@/lib/planner/types";
import { shortDate } from "./PlanView";
import { brandSafe } from "@/app/components/Brand";

const fieldClass =
  "w-full rounded-[14px] border border-transparent bg-[#f5f5f7] px-4 py-3 text-[16px] text-black placeholder:text-black/40 focus-visible:!rounded-[14px] focus:bg-white focus:border-black/15 aria-[invalid=true]:border-red-700";
const labelClass = "block text-[13px] font-semibold text-black/60 mb-1.5 px-1";

/**
 * "Request this plan": name, email, phone, notes and consent. The plan is
 * not sent from here; the server attaches the last plan it priced for this
 * session. The transport add-ons chosen on the day cards are sent with it,
 * to be quoted by hand, and so are the plan's drives the guest switched off
 * and the experiences they removed.
 */
export default function EnquiryForm({
  sessionId,
  hasPartnerLinks,
  addOns = [],
  removedTransfers = [],
  removedExperiences = [],
  onCancel,
}: {
  sessionId: string;
  hasPartnerLinks: boolean;
  addOns?: TransportAddOn[];
  removedTransfers?: TransferLine[];
  removedExperiences?: ExperienceLine[];
  onCancel: () => void;
}) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", notes: "" });
  const [consent, setConsent] = useState(false);
  const [company, setCompany] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);
  useEffect(() => {
    if (state === "sent") doneRef.current?.focus();
  }, [state]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!consent) {
      setError("Please confirm you are happy for us to contact you about this enquiry.");
      return;
    }
    setState("sending");
    try {
      const res = await fetch("/api/planner/enquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          ...form,
          notes: form.notes || undefined,
          addOns: addOns.length ? addOns : undefined,
          removedTransfers: removedTransfers.length ? removedTransfers.map((t) => t.ref) : undefined,
          removedExperiences: removedExperiences.length ? removedExperiences.map((e) => e.ref) : undefined,
          consent: true,
          company,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? "We could not send your request. Please try again.");
        setState("idle");
        return;
      }
      setState("sent");
    } catch {
      setError("You seem to be offline. Please check your connection and try again.");
      setState("idle");
    }
  };

  if (state === "sent") {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="mt-4 rounded-[24px] bg-white p-5 md:p-7 shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_12px_32px_-18px_rgba(0,0,0,0.2)]">
        <p className="text-[19px] font-semibold tracking-[-0.02em]">Request received</p>
        <p className="mt-3 text-[15px] leading-relaxed">
          Thank you. Your plan is with our concierge, who will confirm availability and prices with you directly, usually within a day.
          {hasPartnerLinks && " Items marked Book can be reserved straight away on our partners' pages."}
        </p>
      </div>
    );
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <form onSubmit={submit} noValidate className="mt-4 rounded-[24px] bg-white p-5 md:p-7 relative shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_12px_32px_-18px_rgba(0,0,0,0.2)]" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="text-[19px] font-semibold tracking-[-0.02em]">
        Request this plan
      </h3>
      <p className="mt-1.5 text-[15px] text-black/60 leading-relaxed">
        We confirm everything by hand before anything is booked. No payment is taken here.
      </p>

      {addOns.length > 0 && (
        <div className="mt-4 rounded-[18px] bg-[#f5f5f7] px-4 py-3">
          <p className="text-[13px] font-semibold text-black/60">Transport you added</p>
          <ul className="mt-2 text-sm space-y-1">
            {[...addOns]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((a) => (
                <li key={`${a.kind}-${a.date}`} className="flex justify-between gap-3">
                  <span>
                    {shortDate(a.date)} · {TRANSPORT_ADD_ONS[a.kind]}
                  </span>
                  <span className="text-black/55 whitespace-nowrap">price on request</span>
                </li>
              ))}
          </ul>
        </div>
      )}

      {removedExperiences.length > 0 && (
        <div className="mt-4 rounded-[18px] bg-[#f5f5f7] px-4 py-3">
          <p className="text-[13px] font-semibold text-black/60">Experiences you removed</p>
          <ul className="mt-2 text-sm space-y-1">
            {removedExperiences.map((e) => (
              <li key={e.ref} className="line-through decoration-black/40">
                {e.date ? `${shortDate(e.date)} · ` : ""}
                {e.title}
              </li>
            ))}
          </ul>
        </div>
      )}

      {removedTransfers.length > 0 && (
        <div className="mt-4 rounded-[18px] bg-[#f5f5f7] px-4 py-3">
          <p className="text-[13px] font-semibold text-black/60">Transport you removed</p>
          <ul className="mt-2 text-sm space-y-1">
            {removedTransfers.map((t) => (
              <li key={t.ref} className="line-through decoration-black/40">
                {t.date ? `${shortDate(t.date)} · ` : ""}
                {t.from} → {t.to}
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-[14px] bg-red-50 px-4 py-3 text-[14px] font-medium text-red-700 leading-relaxed">
          {error}
        </p>
      )}

      <div className="mt-5 grid gap-4">
        <div>
          <label htmlFor={`${id}-name`} className={labelClass}>Name</label>
          <input ref={nameRef} id={`${id}-name`} required maxLength={120} autoComplete="name" value={form.name} onChange={set("name")} className={fieldClass} />
        </div>
        <div>
          <label htmlFor={`${id}-email`} className={labelClass}>Email</label>
          <input id={`${id}-email`} type="email" required maxLength={254} autoComplete="email" value={form.email} onChange={set("email")} className={fieldClass} />
        </div>
        <div>
          <label htmlFor={`${id}-phone`} className={labelClass}>Phone (with country code)</label>
          <input id={`${id}-phone`} type="tel" required maxLength={20} autoComplete="tel" placeholder="+33 6 12 34 56 78" value={form.phone} onChange={set("phone")} className={fieldClass} />
        </div>
        <div>
          <label htmlFor={`${id}-notes`} className={labelClass}>Anything we should know (optional)</label>
          <textarea id={`${id}-notes`} rows={3} maxLength={2000} value={form.notes} onChange={set("notes")} className={`${fieldClass} resize-none`} />
        </div>
        <label htmlFor={`${id}-consent`} className="flex items-start gap-3 cursor-pointer">
          <input
            id={`${id}-consent`}
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 w-5 h-5 shrink-0 accent-black cursor-pointer"
          />
          <span className="text-[13px] leading-[1.5] text-black/65">
            {brandSafe(CONTACT_CONSENT_TEXT.replace(" and I have read the Privacy Policy.", ""))} and I have read the{" "}
            <Link href="/privacy" target="_blank" className="border-b border-black text-black">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
      </div>

      {/* Honeypot: off-screen, not announced, never focusable. */}
      <div aria-hidden="true" className="absolute left-[-9999px] top-auto w-px h-px overflow-hidden">
        <label htmlFor={`${id}-company`}>Company</label>
        <input id={`${id}-company`} type="text" tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} />
      </div>

      <div className="mt-5 flex flex-col sm:flex-row gap-3">
        <button
          type="submit"
          disabled={state === "sending"}
          className="flex-1 h-[54px] rounded-full bg-black text-white px-6 text-[16px] font-semibold tracking-[-0.01em] hover:bg-black/85 transition-colors disabled:opacity-50 focus-visible:!rounded-full"
        >
          {state === "sending" ? "Sending…" : "Send my request"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-[54px] rounded-full bg-black/[0.06] px-7 text-[16px] font-semibold tracking-[-0.01em] hover:bg-black/[0.1] transition-colors focus-visible:!rounded-full"
        >
          Back
        </button>
      </div>
    </form>
  );
}
