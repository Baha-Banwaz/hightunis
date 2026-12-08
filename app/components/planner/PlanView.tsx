"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Car, Check, Moon, Plus, Ticket } from "lucide-react";
import {
  TRANSPORT_ADD_ONS,
  type ExperienceLine,
  type Plan,
  type PlanDay,
  type StayLine,
  type TransferLine,
  type TransportAddOn,
  type TransportAddOnKind,
} from "@/lib/planner/types";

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
function Photo({ src, alt, className = "aspect-[16/10]", fallback = "bg-stone" }: { src: string | null; alt: string; className?: string; fallback?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <div className={`${className} ${fallback}`} aria-hidden="true" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`${className} w-full object-cover bg-stone`} />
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

/** Hours, to the nearest half: 210 minutes reads "about 3.5 h". */
const hours = (minutes: number | null) => (minutes ? `about ${Math.round(minutes / 30) / 2} h` : null);

/** The sea and sky of the hero, for a day with no photo of its own. */
const SEA = "bg-[radial-gradient(120%_120%_at_20%_0%,#cfe8ff_0%,#62b6ff_40%,#1f4fd1_100%)]";

type DayCardData = {
  key: string;
  number: number | null;
  date: string;
  title: string;
  location: string;
  activities: string[];
  stay: StayLine | undefined;
  experiences: ExperienceLine[];
  transfers: TransferLine[];
  addOnKinds: TransportAddOnKind[];
};

/**
 * One card per day of the plan, with what is booked for it: the night's
 * stay, the day's experiences and transfers. The first day offers an airport
 * pickup, the last an airport drop-off, and every day a private driver. If
 * the itinerary stops short of the checkout date, a "Departure" card is added
 * for it, so the drop-off has a day to go on.
 */
function dayCards(plan: Plan): DayCardData[] {
  const stayOn = (date: string) => plan.stays.find((s) => s.checkin <= date && date < s.checkout);
  const days: (PlanDay & { number: number | null })[] = plan.days.map((d, i) => ({ ...d, number: i + 1 }));
  if (!days.some((d) => d.date === plan.checkout)) {
    const lastStay = plan.stays[plan.stays.length - 1];
    days.push({ date: plan.checkout, title: "Departure", location: lastStay?.destination ?? days[days.length - 1]?.location ?? "", activities: lastStay ? [`Check out of ${lastStay.name}`] : [], number: null });
  }
  return days.map((d, i) => {
    const addOnKinds: TransportAddOnKind[] = [];
    if (i === 0) addOnKinds.push("airport_pickup");
    if (i === days.length - 1 && d.date === plan.checkout) addOnKinds.push("airport_dropoff");
    addOnKinds.push("private_driver");
    return {
      key: `${d.date}-${i}`,
      number: d.number,
      date: d.date,
      title: d.title,
      location: d.location,
      activities: d.activities,
      stay: stayOn(d.date),
      experiences: plan.experiences.filter((e) => e.date === d.date),
      transfers: plan.transfers.filter((t) => t.date === d.date),
      addOnKinds,
    };
  });
}

const SHORT_ADD_ON: Record<TransportAddOnKind, string> = {
  airport_pickup: "Airport pickup",
  airport_dropoff: "Airport drop-off",
  private_driver: "Private driver",
};

function DayCard({
  day,
  addOns,
  onToggleAddOn,
}: {
  day: DayCardData;
  addOns: TransportAddOn[];
  onToggleAddOn?: (addOn: TransportAddOn) => void;
}) {
  // The day's tour first: the hotel photo repeats on every night of a stay.
  const photo = day.experiences.find((e) => e.photo)?.photo ?? day.stay?.photo ?? null;
  return (
    <li className="snap-start shrink-0 w-[272px] md:w-[300px] rounded-3xl bg-white border border-black/10 overflow-hidden flex flex-col">
      <div className="relative">
        <Photo src={photo} alt="" className="h-32 md:h-36" fallback={SEA} />
        <span className="absolute top-3 left-3 rounded-full bg-white/90 backdrop-blur px-3 py-1 text-[12px] font-semibold">
          {day.number ? `Day ${day.number}` : "Departure"}
        </span>
        <span className="absolute top-3 right-3 rounded-full bg-black/55 backdrop-blur text-white px-3 py-1 text-[12px] font-medium">{shortDate(day.date)}</span>
      </div>
      <div className="p-4 flex flex-col gap-3 flex-1">
        <div>
          <p className={`${label} text-black/50`}>{day.location}</p>
          <h4 className="mt-1 text-[17px] font-medium tracking-[-0.01em] leading-snug">{day.title}</h4>
        </div>
        {day.activities.length > 0 && (
          <ul className="text-[14px] text-black/70 space-y-1">
            {day.activities.map((a) => (
              <li key={a} className="flex gap-2">
                <span aria-hidden="true" className="mt-[9px] w-1 h-1 rounded-full bg-black/40 shrink-0" />
                {a}
              </li>
            ))}
          </ul>
        )}
        {(day.stay || day.experiences.length > 0 || day.transfers.length > 0) && (
          <ul className="flex flex-col gap-2 text-[13px] border-t border-black/10 pt-3">
            {day.transfers.map((t) => (
              <li key={t.ref} className="flex gap-2">
                <Car size={15} className="mt-0.5 shrink-0 text-[#1f4fd1]" aria-hidden="true" />
                <span>
                  {t.from} → {t.to}
                  <span className="text-black/55">
                    {" "}· {[hours(t.durationMinutes), t.totalEur === null ? "price on request" : eur(t.totalEur)].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </li>
            ))}
            {day.experiences.map((e) => (
              <li key={e.ref} className="flex gap-2">
                <Ticket size={15} className="mt-0.5 shrink-0 text-[#1f4fd1]" aria-hidden="true" />
                <span>{e.title}</span>
              </li>
            ))}
            {day.stay && (
              <li className="flex gap-2">
                <Moon size={15} className="mt-0.5 shrink-0 text-[#1f4fd1]" aria-hidden="true" />
                <span>
                  <span className="text-black/55">Tonight · </span>
                  {day.stay.name}
                </span>
              </li>
            )}
          </ul>
        )}
        {onToggleAddOn && (
          <div className="mt-auto pt-1 flex flex-wrap gap-2" role="group" aria-label={`Transport for ${shortDate(day.date)}`}>
            {day.addOnKinds.map((kind) => {
              const on = addOns.some((a) => a.kind === kind && a.date === day.date);
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggleAddOn({ kind, date: day.date })}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:!rounded-full ${
                    on ? "bg-black text-white" : "border border-dashed border-black/30 text-black/70 hover:border-black hover:text-black"
                  }`}
                >
                  {on ? <Check size={13} aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
                  {SHORT_ADD_ON[kind]}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </li>
  );
}

/** The plan's days as a row of cards that scrolls sideways, with arrows on larger screens. */
function DayByDay({ plan, addOns, onToggleAddOn }: { plan: Plan; addOns: TransportAddOn[]; onToggleAddOn?: (addOn: TransportAddOn) => void }) {
  const rowRef = useRef<HTMLUListElement>(null);
  // The first card in view, and whether the row can scroll either way.
  const [view, setView] = useState({ first: 0, atStart: true, atEnd: false });
  const cards = dayCards(plan);

  const step = () => {
    const first = rowRef.current?.firstElementChild as HTMLElement | null;
    return first ? first.offsetWidth + 16 : 300;
  };
  const go = (direction: 1 | -1) => rowRef.current?.scrollBy({ left: direction * step(), behavior: "smooth" });
  const onScroll = () => {
    const row = rowRef.current;
    if (!row) return;
    setView({
      first: Math.min(cards.length - 1, Math.round(row.scrollLeft / step())),
      atStart: row.scrollLeft <= 4,
      atEnd: row.scrollLeft + row.clientWidth >= row.scrollWidth - 4,
    });
  };
  // Before any scroll: can the row scroll at all? Measured once it is laid out.
  const measure = (row: HTMLUListElement | null) => {
    rowRef.current = row;
    if (row && row.scrollWidth <= row.clientWidth + 4 && !view.atEnd) setView((v) => ({ ...v, atEnd: true }));
  };

  const arrow =
    "w-9 h-9 rounded-full border border-black/12 bg-white flex items-center justify-center hover:bg-black hover:text-white hover:border-black transition-colors disabled:opacity-30 disabled:pointer-events-none focus-visible:!rounded-full";

  return (
    <section className="mt-6">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className={`${label} text-black/55`}>Day by day</h3>
        <div className="hidden md:flex items-center gap-3">
          <span className="text-[12px] text-black/50 tabular-nums" aria-live="off">
            {cards[view.first]?.number ? `Day ${cards[view.first]!.number} of ${plan.days.length}` : "Departure"}
          </span>
          <button type="button" className={arrow} onClick={() => go(-1)} disabled={view.atStart} aria-label="Previous day">
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
          <button type="button" className={arrow} onClick={() => go(1)} disabled={view.atEnd} aria-label="Next day">
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <ul
        ref={measure}
        onScroll={onScroll}
        className="flex items-stretch gap-4 overflow-x-auto snap-x snap-mandatory -mx-5 px-5 md:-mx-7 md:px-7 scroll-px-5 md:scroll-px-7 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {cards.map((day) => (
          <DayCard key={day.key} day={day} addOns={addOns} onToggleAddOn={onToggleAddOn} />
        ))}
      </ul>
    </section>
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

export default function PlanView({
  plan,
  onRequest,
  addOns = [],
  onToggleAddOn,
}: {
  plan: Plan;
  onRequest?: () => void;
  /** Transport add-ons chosen on the day cards; toggles show only with onToggleAddOn. */
  addOns?: TransportAddOn[];
  onToggleAddOn?: (addOn: TransportAddOn) => void;
}) {
  const { totals } = plan;
  // Counted from the lines, so plans saved before onRequestCount still work.
  const pendingCount = plan.transfers.filter((t) => t.totalEur === null).length;
  const travellers = plan.adults + plan.childrenAges.length;
  const sortedAddOns = [...addOns].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="mt-4 rounded-[28px] bg-[#f4f4f2] p-5 md:p-7">
      <p className={`${label} text-black/60`}>
        Your plan · {shortDate(plan.checkin)} – {shortDate(plan.checkout)} · {travellers} guest{travellers === 1 ? "" : "s"}
      </p>
      <p className="mt-3 max-w-[760px] text-[15px] leading-relaxed">{plan.intro}</p>

      <DayByDay plan={plan} addOns={addOns} onToggleAddOn={onToggleAddOn} />

      {plan.stays.length > 0 && (
        <Section title="Where you stay">
          <ul className="grid gap-4 md:grid-cols-2">
            {plan.stays.map((s) => (
              <StayCard key={s.ref} stay={s} />
            ))}
          </ul>
        </Section>
      )}

      {plan.experiences.length > 0 && (
        <Section title="Experiences">
          <ul className="grid gap-3 md:grid-cols-2">
            {plan.experiences.map((e) => (
              <ExperienceCard key={e.ref} exp={e} />
            ))}
          </ul>
        </Section>
      )}

      {(plan.transfers.length > 0 || sortedAddOns.length > 0) && (
        <Section title="Transport">
          <ul className="rounded-2xl bg-white px-4">
            {plan.transfers.map((t) => (
              <TransferRow key={t.ref} t={t} />
            ))}
            {sortedAddOns.map((a) => (
              <li key={`${a.kind}-${a.date}`} className="flex items-start justify-between gap-3 py-3 border-b border-black/10 last:border-b-0">
                <div>
                  <p className="text-sm font-medium">{TRANSPORT_ADD_ONS[a.kind]}</p>
                  <p className={`${label} text-black/60 mt-1`}>{shortDate(a.date)} · added by you</p>
                </div>
                <p className={`${label} text-black/60 whitespace-nowrap pt-0.5`}>Price on request</p>
              </li>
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
        <dl className="text-sm rounded-2xl bg-white px-4 py-2 md:max-w-[520px]">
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
          {sortedAddOns.length > 0 && (
            <div className="flex justify-between py-1">
              <dt>Transport add-ons ({sortedAddOns.length})</dt>
              <dd>On request</dd>
            </div>
          )}
          <div className="flex justify-between py-2 mt-1 border-t border-black/15 text-base font-bold">
            <dt>Total</dt>
            <dd>{totals.totalEur > 0 ? eur(totals.totalEur) : "On request"}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-black/60 leading-relaxed md:max-w-[640px]">
          {pendingCount > 0 && (
            <>
              {pendingCount === 1 ? "The transfer marked price on request is" : "Transfers marked price on request are"} not in the total;
              HighTunis quotes {pendingCount === 1 ? "it" : "them"} when confirming your plan.{" "}
            </>
          )}
          {sortedAddOns.length > 0 && <>Transport add-ons are quoted by HighTunis too. </>}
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
          className="mt-6 w-full md:max-w-[520px] rounded-full bg-black text-white px-6 py-4 text-[11px] font-bold uppercase tracking-[3px] hover:bg-black/80 transition-colors focus-visible:!rounded-full"
        >
          Request this plan
        </button>
      )}
    </div>
  );
}
