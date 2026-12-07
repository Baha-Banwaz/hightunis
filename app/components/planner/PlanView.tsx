"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { ExperienceLine, Plan, StayLine, TransferLine } from "@/lib/planner/types";

const eurFormat = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
export const eur = (n: number) => eurFormat.format(n);

const dateFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const shortDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : dateFormat.format(d);
};

const label = "text-[10px] font-bold uppercase tracking-[2px]";

/**
 * A supplier photo. Plain <img> on purpose: these come from LiteAPI and
 * Viator hosts we do not control, and routing them through next/image would
 * proxy third-party images through our own server. A failed image collapses
 * to a plain panel instead of a broken icon.
 */
function Photo({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <div className="aspect-[16/10] bg-stone" aria-hidden="true" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="aspect-[16/10] w-full object-cover bg-stone" />
  );
}

function BookingTag({ bookedBy, url, name }: { bookedBy: string; url: string | null; name: string }) {
  if (bookedBy === "partner_link" && url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className="inline-flex items-center gap-1 rounded-full bg-black text-white px-4 py-2 text-[10px] font-bold uppercase tracking-[2px] hover:bg-black/80 transition-colors focus-visible:!rounded-full"
      >
        Book <span className="sr-only">{name} (opens in a new tab)</span>
        <ArrowUpRight size={12} aria-hidden="true" />
      </a>
    );
  }
  return <span className={`${label} text-black/60`}>Arranged by HighTunis</span>;
}

function StayCard({ stay }: { stay: StayLine }) {
  return (
    <li className="rounded-3xl border border-black/10 bg-white overflow-hidden">
      <Photo src={stay.photo} alt={stay.name} />
      <div className="p-4 flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {stay.kind === "partner" && <span className={`${label} rounded-full bg-black text-white px-2.5 py-1`}>HighTunis partner</span>}
          {stay.refundable === true && <span className={`${label} rounded-full border border-black px-2.5 py-1`}>Refundable</span>}
          {stay.refundable === false && <span className={`${label} rounded-full border border-black/30 text-black/60 px-2.5 py-1`}>Non-refundable</span>}
        </div>
        <h4 className="text-lg font-medium tracking-[-0.02em] leading-tight">{stay.name}</h4>
        <p className={`${label} text-black/60`}>
          {stay.destination} · {shortDate(stay.checkin)} – {shortDate(stay.checkout)} · {stay.nights} night{stay.nights === 1 ? "" : "s"}
        </p>
        {(stay.rating !== null || stay.stars !== null || stay.board) && (
          <p className="text-sm text-black/70">
            {[
              stay.stars ? `${stay.stars}★` : null,
              stay.rating !== null ? `${stay.rating.toFixed(1)}/10${stay.reviews ? ` (${stay.reviews.toLocaleString("en-GB")} reviews)` : ""}` : null,
              stay.board,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        <div className="flex items-end justify-between gap-3 mt-1">
          <div>
            <p className="text-lg font-bold tracking-tight">{eur(stay.totalEur)}</p>
            {stay.payLocallyEur > 0 && <p className="text-xs text-black/60">+ {eur(stay.payLocallyEur)} paid at the hotel</p>}
          </div>
          <BookingTag bookedBy={stay.bookedBy} url={stay.bookingUrl} name={stay.name} />
        </div>
      </div>
    </li>
  );
}

function ExperienceCard({ exp }: { exp: ExperienceLine }) {
  return (
    <li className="rounded-2xl border border-black/10 bg-white overflow-hidden grid grid-cols-[96px_1fr]">
      <div className="h-full [&>*]:h-full [&>*]:aspect-auto">
        <Photo src={exp.photo} alt="" />
      </div>
      <div className="p-3 flex flex-col gap-1">
        <h4 className="text-sm font-medium leading-snug">{exp.title}</h4>
        <p className={`${label} text-black/60`}>
          {[exp.destination, exp.date ? shortDate(exp.date) : null, exp.duration].filter(Boolean).join(" · ")}
        </p>
        {exp.rating !== null && (
          <p className="text-xs text-black/70">
            {exp.rating.toFixed(1)}/5{exp.reviews ? ` (${exp.reviews.toLocaleString("en-GB")})` : ""}
          </p>
        )}
        <div className="flex items-center justify-between gap-2 mt-1">
          <p className="text-sm font-bold">from {eur(exp.fromPriceEur)} pp</p>
          <BookingTag bookedBy={exp.bookedBy} url={exp.url} name={exp.title} />
        </div>
      </div>
    </li>
  );
}

function TransferRow({ t }: { t: TransferLine }) {
  return (
    <li className="flex items-start justify-between gap-3 py-3 border-b border-black/10 last:border-b-0">
      <div>
        <p className="text-sm font-medium">
          {t.from} → {t.to}
        </p>
        <p className={`${label} text-black/60 mt-1`}>
          {[t.date ? shortDate(t.date) : null, `${t.vehicles > 1 ? `${t.vehicles} × ` : ""}private ${t.vehicle}`, t.durationMinutes ? `about ${Math.round(t.durationMinutes / 30) / 2} h` : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      {t.totalEur === null ? (
        <p className={`${label} text-black/60 whitespace-nowrap pt-0.5`}>Price on request</p>
      ) : (
        <p className="text-sm font-bold whitespace-nowrap">{eur(t.totalEur)}</p>
      )}
    </li>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className={`${label} text-black/55 mb-3`}>{title}</h3>
      {children}
    </section>
  );
}

export default function PlanView({ plan, onRequest }: { plan: Plan; onRequest?: () => void }) {
  const { totals } = plan;
  // Counted from the lines, so plans saved before onRequestCount still work.
  const pendingCount = plan.transfers.filter((t) => t.totalEur === null).length;
  const travellers = plan.adults + plan.childrenAges.length;
  return (
    <div className="mt-4 rounded-[28px] bg-[#f4f4f2] p-5 md:p-7">
      <p className={`${label} text-black/60`}>
        Your plan · {shortDate(plan.checkin)} – {shortDate(plan.checkout)} · {travellers} guest{travellers === 1 ? "" : "s"}
      </p>
      <p className="mt-3 text-[15px] leading-relaxed">{plan.intro}</p>

      <Section title="Day by day">
        <ol className="relative border-l border-black/15 ml-1.5">
          {plan.days.map((day) => (
            <li key={day.date + day.title} className="pl-5 pb-5 last:pb-0 relative">
              <span className="absolute -left-[6.5px] top-1 w-3 h-3 rounded-full bg-black ring-4 ring-[#f4f4f2]" aria-hidden="true" />
              <p className={`${label} text-black/60`}>
                {shortDate(day.date)} · {day.location}
              </p>
              <p className="text-[15px] font-medium mt-1">{day.title}</p>
              {day.activities.length > 0 && (
                <ul className="mt-1 text-sm text-black/75 list-none space-y-0.5">
                  {day.activities.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </Section>

      {plan.stays.length > 0 && (
        <Section title="Where you stay">
          <ul className="grid gap-4">
            {plan.stays.map((s) => (
              <StayCard key={s.ref} stay={s} />
            ))}
          </ul>
        </Section>
      )}

      {plan.experiences.length > 0 && (
        <Section title="Experiences">
          <ul className="grid gap-3">
            {plan.experiences.map((e) => (
              <ExperienceCard key={e.ref} exp={e} />
            ))}
          </ul>
        </Section>
      )}

      {plan.transfers.length > 0 && (
        <Section title="Private transfers">
          <ul className="rounded-2xl bg-white px-4">
            {plan.transfers.map((t) => (
              <TransferRow key={t.ref} t={t} />
            ))}
          </ul>
        </Section>
      )}

      {plan.notes.length > 0 && (
        <Section title="Good to know">
          <ul className="text-sm text-black/75 space-y-1">
            {plan.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Indicative total">
        <dl className="text-sm rounded-2xl bg-white px-4 py-2">
          {(
            [
              ["Stays", totals.staysEur, false],
              ["Transfers", totals.transfersEur, pendingCount > 0],
              ["Experiences", totals.experiencesEur, false],
            ] as const
          )
            .filter(([, v, pending]) => v > 0 || pending)
            .map(([k, v, pending]) => (
              <div key={k} className="flex justify-between py-1">
                <dt>{k}</dt>
                <dd>{v > 0 ? `${eur(v)}${pending ? " + on request" : ""}` : "On request"}</dd>
              </div>
            ))}
          <div className="flex justify-between py-2 mt-1 border-t border-black/15 text-base font-bold">
            <dt>Total</dt>
            <dd>{totals.totalEur > 0 ? eur(totals.totalEur) : "On request"}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-black/60 leading-relaxed">
          {pendingCount > 0 && (
            <>
              {pendingCount === 1 ? "The transfer marked price on request is" : "Transfers marked price on request are"} not in the total;
              HighTunis quotes {pendingCount === 1 ? "it" : "them"} when confirming your plan.{" "}
            </>
          )}
          {totals.payLocallyEur > 0 && <>Plus {eur(totals.payLocallyEur)} in local taxes paid at the hotels. </>}
          {totals.partnerLinksEur > 0 && <>Items marked Book ({eur(totals.partnerLinksEur)}) are booked and paid directly with our partners. </>}
          {totals.hightunisEur > 0 && (
            <>
              HighTunis arranges {totals.partnerLinksEur > 0 ? `the rest (${eur(totals.hightunisEur)})` : "all of it"} and confirms availability
              and price with you before anything is booked.{" "}
            </>
          )}
          Prices are indicative until confirmed.
        </p>
      </Section>

      {onRequest && (
      <button
        type="button"
        onClick={onRequest}
        className="mt-6 w-full rounded-full bg-black text-white px-6 py-4 text-[11px] font-bold uppercase tracking-[3px] hover:bg-black/80 transition-colors focus-visible:!rounded-full"
      >
        Request this plan
      </button>
      )}
    </div>
  );
}
