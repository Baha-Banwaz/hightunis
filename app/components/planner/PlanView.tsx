"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  BedDouble,
  CalendarDays,
  CarFront,
  Check,
  Clock,
  Coffee,
  DoorOpen,
  MapPin,
  Moon,
  PlaneLanding,
  PlaneTakeoff,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  Info,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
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
const centsFormat = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Euros as the partner shows them: €61, or €60.95 when there are cents. */
const eurExact = (n: number) => (Number.isInteger(n) ? eur(n) : centsFormat.format(n));

const dateFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const shortDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : dateFormat.format(d);
};

const longDateFormat = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const longDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : longDateFormat.format(d);
};

/** Hours, to the nearest half: 210 minutes reads "about 3.5 h". */
const hours = (minutes: number | null) => (minutes ? `about ${Math.round(minutes / 30) / 2} h` : null);

/** The sea and sky of the hero, for a day with no photo of its own. */
const SEA = "bg-[radial-gradient(120%_120%_at_20%_0%,#cfe8ff_0%,#62b6ff_40%,#1f4fd1_100%)]";
const BLUE = "text-[#1f4fd1]";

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
        className="inline-flex items-center gap-1.5 rounded-full bg-black text-white px-5 py-2.5 text-[14px] font-semibold hover:bg-black/80 transition-colors focus-visible:!rounded-full"
      >
        Book <span className="sr-only">{name} (opens in a new tab)</span>
        <ArrowUpRight size={16} aria-hidden="true" />
      </a>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-black/65">
      <Check size={15} aria-hidden="true" /> HighTunis arranges it
    </span>
  );
}

/** A small fact with its icon: "about 3 h", "4.8", "Breakfast included". */
function Fact({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon size={15} aria-hidden="true" className="shrink-0 text-black/45" />
      {children}
    </span>
  );
}

// --- the day cards ---------------------------------------------------------------

type DayItem =
  | { kind: "transfer"; transfer: TransferLine }
  | { kind: "experience"; experience: ExperienceLine }
  /** The stay in full, on its first day in the plan. */
  | { kind: "checkin"; stay: StayLine }
  /** Later nights of the same stay: just the name. */
  | { kind: "night"; stay: StayLine }
  | { kind: "checkout"; stay: StayLine };

type DayCardData = {
  key: string;
  /** null for the Departure card added after the last day. */
  number: number | null;
  date: string;
  title: string;
  location: string;
  activities: string[];
  items: DayItem[];
  photo: string | null;
  addOnKinds: TransportAddOnKind[];
  /** The day's planned drives, removed ones included: each gets an on/off button. */
  transfers: TransferLine[];
};

/**
 * One card per day, holding everything booked for it: the drive, the day's
 * experiences and the night's stay, so the plan reads top to bottom with
 * nothing to cross-reference. The first day offers an airport pickup, the
 * last an airport drop-off, and the days between a private driver; a day with
 * a planned drive has that drive as its private driver, switched on, and the
 * guest can switch it off (a ref in `removed`). If the itinerary stops short
 * of the checkout date, a "Departure" card is added for it. Items whose date
 * matches no card are returned separately.
 */
function dayCards(plan: Plan, removed: ReadonlySet<string>): { cards: DayCardData[]; unplaced: DayItem[] } {
  const days: (PlanDay & { number: number | null })[] = plan.days.map((d, i) => ({ ...d, number: i + 1 }));
  const lastStay = plan.stays[plan.stays.length - 1];
  const addedDeparture = !days.some((d) => d.date === plan.checkout);
  if (addedDeparture) {
    days.push({ date: plan.checkout, title: "Departure", location: lastStay?.destination ?? days[days.length - 1]?.location ?? "", activities: [], number: null });
  }
  const dates = new Set(days.map((d) => d.date));
  const stayOn = (date: string) => plan.stays.find((s) => s.checkin <= date && date < s.checkout);
  const shown = new Set<string>();

  const cards = days.map((d, i): DayCardData => {
    const transfers = plan.transfers.filter((t) => t.date === d.date);
    const items: DayItem[] = [
      ...transfers.filter((t) => !removed.has(t.ref)).map((transfer) => ({ kind: "transfer" as const, transfer })),
      ...plan.experiences.filter((e) => e.date === d.date).map((experience) => ({ kind: "experience" as const, experience })),
    ];
    const stay = stayOn(d.date);
    if (stay) {
      items.push({ kind: shown.has(stay.ref) ? "night" : "checkin", stay });
      shown.add(stay.ref);
    } else if (addedDeparture && i === days.length - 1 && lastStay) {
      items.push({ kind: "checkout", stay: lastStay });
    }

    const first = i === 0;
    const last = i === days.length - 1;
    const addOnKinds: TransportAddOnKind[] = [];
    if (first) addOnKinds.push("airport_pickup");
    if (last && d.date === plan.checkout) addOnKinds.push("airport_dropoff");
    // Arrival and departure days get the airport; a day with a planned drive
    // already has its driver.
    if (!first && !last && transfers.length === 0) addOnKinds.push("private_driver");

    // The day's tour first: the hotel photo repeats on every night of a stay.
    const tourPhoto = items.flatMap((x) => (x.kind === "experience" && x.experience.photo ? [x.experience.photo] : []))[0];
    const photo = tourPhoto ?? stay?.photo ?? (i === days.length - 1 ? lastStay?.photo : null) ?? null;

    return { key: `${d.date}-${i}`, number: d.number, date: d.date, title: d.title, location: d.location, activities: d.activities.slice(0, 3), items, photo, addOnKinds, transfers };
  });

  const unplaced: DayItem[] = [
    ...plan.transfers.filter((t) => !t.date || !dates.has(t.date)).map((transfer) => ({ kind: "transfer" as const, transfer })),
    ...plan.experiences.filter((e) => !e.date || !dates.has(e.date)).map((experience) => ({ kind: "experience" as const, experience })),
    ...plan.stays.filter((s) => !shown.has(s.ref)).map((stay) => ({ kind: "checkin" as const, stay })),
  ];
  return { cards, unplaced };
}

const ADD_ON: Record<TransportAddOnKind, { text: string; icon: LucideIcon }> = {
  airport_pickup: { text: "Airport pickup", icon: PlaneLanding },
  airport_dropoff: { text: "Airport drop-off", icon: PlaneTakeoff },
  private_driver: { text: "Private driver", icon: CarFront },
};

const EASE = [0.22, 1, 0.36, 1] as const;
const rise = {
  hidden: { opacity: 0, y: 32, transition: { duration: 0.2 } },
  shown: (delay: number = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE, delay, staggerChildren: 0.08, delayChildren: delay + 0.15 } }),
};
const rowIn = {
  hidden: { opacity: 0, x: -14 },
  shown: { opacity: 1, x: 0, transition: { duration: 0.4, ease: EASE } },
};
const photoIn = {
  hidden: { scale: 1.08 },
  shown: { scale: 1, transition: { duration: 0.9, ease: EASE } },
};

/** One row inside a day: an icon, what it is, a few facts, and its price or Book. */
function ItemRow({ item, guests }: { item: DayItem; guests: number }) {
  let Icon: LucideIcon;
  let title: React.ReactNode;
  let facts: React.ReactNode = null;
  let side: React.ReactNode = null;

  switch (item.kind) {
    case "transfer": {
      const t = item.transfer;
      Icon = CarFront;
      title = (
        <>
          {t.from} <span aria-hidden="true">→</span>
          <span className="sr-only">to</span> {t.to}
        </>
      );
      facts = (
        <>
          {t.durationMinutes ? <Fact icon={Clock}>{hours(t.durationMinutes)}</Fact> : null}
          <Fact icon={CarFront}>
            {t.vehicles > 1 ? `${t.vehicles} × ` : ""}private {t.vehicle}
          </Fact>
        </>
      );
      side = t.totalEur === null ? <span className="text-[14px] text-black/65">Price on request</span> : <span className="text-[17px] font-semibold">{eur(t.totalEur)}</span>;
      break;
    }
    case "experience": {
      const e = item.experience;
      Icon = Ticket;
      title = e.title;
      facts = (
        <>
          {e.duration ? <Fact icon={Clock}>{e.duration}</Fact> : null}
          {e.rating !== null ? (
            <Fact icon={Star}>
              {e.rating.toFixed(1)}
              {e.reviews ? <span className="text-black/50"> ({e.reviews.toLocaleString("en-GB")})</span> : null}
            </Fact>
          ) : null}
        </>
      );
      side = (
        <>
          {e.priceForParty ? (
            // Viator's own price for this party and day: the total they will see.
            <span className="text-[17px] font-semibold">
              {eurExact(e.totalEur)}{" "}
              <span className="text-[13px] font-normal text-black/60">
                for {guests} guest{guests === 1 ? "" : "s"}
              </span>
            </span>
          ) : (
            <span className="text-[17px] font-semibold">
              <span className="text-[13px] font-normal text-black/60">from</span> {eurExact(e.fromPriceEur)}{" "}
              <span className="text-[13px] font-normal text-black/60">per person</span>
            </span>
          )}
          <BookingTag bookedBy={e.bookedBy} url={e.url} name={e.title} />
        </>
      );
      break;
    }
    case "checkin": {
      const s = item.stay;
      Icon = BedDouble;
      title = s.name;
      facts = (
        <>
          <Fact icon={Moon}>
            {s.nights} night{s.nights === 1 ? "" : "s"}
          </Fact>
          {s.board ? <Fact icon={Coffee}>{s.board}</Fact> : null}
          {s.refundable === true ? <Fact icon={ShieldCheck}>Free cancellation</Fact> : null}
          {s.refundable === false ? <Fact icon={ShieldAlert}>Non-refundable</Fact> : null}
          {s.kind === "partner" ? <Fact icon={Sparkles}>HighTunis partner</Fact> : null}
        </>
      );
      side = (
        <>
          <span className="text-right">
            <span className="block text-[17px] font-semibold">{eur(s.totalEur)}</span>
            {s.payLocallyEur > 0 && <span className="block text-[12px] text-black/55">+ {eur(s.payLocallyEur)} at the hotel</span>}
          </span>
          <BookingTag bookedBy={s.bookedBy} url={s.bookingUrl} name={s.name} />
        </>
      );
      break;
    }
    case "night":
      Icon = Moon;
      title = (
        <>
          <span className="text-black/55">Night at </span>
          {item.stay.name}
        </>
      );
      break;
    case "checkout":
      Icon = DoorOpen;
      title = (
        <>
          <span className="text-black/55">Check out of </span>
          {item.stay.name}
        </>
      );
      break;
  }

  return (
    <motion.li variants={rowIn} className="flex flex-wrap items-start sm:items-center gap-x-3 sm:gap-x-4 gap-y-3 rounded-2xl bg-[#f4f4f2] p-3 md:p-4">
      <span className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white flex items-center justify-center shrink-0 ${BLUE}`}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-[180px]">
        <p className="text-[16px] font-medium leading-snug">{title}</p>
        {facts && <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-black/65">{facts}</p>}
      </div>
      {side && <div className="flex items-center gap-3 ml-auto">{side}</div>}
    </motion.li>
  );
}

function DayCard({
  day,
  total,
  addOns,
  onToggleAddOn,
  reduceMotion,
  revealClockRef,
  removedTransfers,
  onToggleTransfer,
  guests,
}: {
  day: DayCardData;
  total: number;
  guests: number;
  addOns: TransportAddOn[];
  onToggleAddOn?: (addOn: TransportAddOn) => void;
  reduceMotion: boolean;
  revealClockRef: React.RefObject<number>;
  removedTransfers: ReadonlySet<string>;
  onToggleTransfer?: (ref: string) => void;
}) {
  // The <li> never moves, and is what is watched: watching the moving card
  // made it flicker at the edge, its own movement pushing it in and out.
  // Not once: leaving the view resets it, so it rises again on the way back.
  const ref = useRef<HTMLLIElement>(null);
  const [reveal, setReveal] = useState({ inView: false, delay: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (!entry.isIntersecting) return setReveal((r) => (r.inView ? { inView: false, delay: 0 } : r));
        // Cards that come into view together rise one after another, from
        // the first day down; a card scrolled to on its own starts at once.
        const now = performance.now();
        const start = Math.max(now, revealClockRef.current);
        revealClockRef.current = start + 160;
        setReveal({ inView: true, delay: (start - now) / 1000 });
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [revealClockRef]);
  const { inView, delay } = reveal;
  const showToggles = (onToggleAddOn && day.addOnKinds.length > 0) || (onToggleTransfer && day.transfers.length > 0);
  const pill = (on: boolean) =>
    `inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-medium transition-colors focus-visible:!rounded-full ${
      on ? "bg-black text-white" : "border border-black/20 text-black/80 hover:border-black hover:text-black"
    }`;

  return (
    <li ref={ref} aria-label={day.number ? `Day ${day.number} of ${total}, ${longDate(day.date)}` : `Departure, ${longDate(day.date)}`}>
    <motion.div
      variants={rise}
      custom={delay}
      initial={reduceMotion ? false : "hidden"}
      animate={reduceMotion || inView ? "shown" : "hidden"}
      className="rounded-[28px] bg-white border border-black/10 overflow-hidden md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]"
    >
      {/* The photo fills its column but never sets the card's height. */}
      <div className="relative overflow-hidden h-48 sm:h-56 md:h-auto md:min-h-[280px]">
        <motion.div variants={photoIn} className="absolute inset-0">
          <Photo src={day.photo} alt="" className="h-full" fallback={SEA} />
        </motion.div>
        <span className="absolute top-4 left-4 rounded-2xl bg-white/95 backdrop-blur px-4 py-2 text-center shadow-sm">
          {day.number ? (
            <>
              <span className="block text-[12px] font-medium text-black/60">Day</span>
              <span className="block text-[28px] font-semibold leading-none tabular-nums">{day.number}</span>
            </>
          ) : (
            <>
              <PlaneTakeoff size={22} aria-hidden="true" className="mx-auto" />
              <span className="block mt-1 text-[12px] font-medium">Departure</span>
            </>
          )}
        </span>
      </div>

      <div className="p-5 md:p-7 flex flex-col gap-4 min-w-0">
        <div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-black/65">
            <Fact icon={CalendarDays}>{longDate(day.date)}</Fact>
            {day.location && <Fact icon={MapPin}>{day.location}</Fact>}
          </p>
          <h4 className="mt-2 text-[22px] md:text-[26px] font-medium tracking-[-0.02em] leading-tight">{day.title}</h4>
          {day.activities.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-[16px] text-black/75">
              {day.activities.map((a) => (
                <li key={a} className="flex gap-2.5">
                  <Check size={18} aria-hidden="true" className={`mt-0.5 shrink-0 ${BLUE}`} />
                  {a}
                </li>
              ))}
            </ul>
          )}
        </div>

        {day.items.length > 0 && (
          <ul className="flex flex-col gap-2.5">
            {day.items.map((item) => (
              <ItemRow key={`${item.kind}-${"stay" in item ? item.stay.ref : item.kind === "transfer" ? item.transfer.ref : item.experience.ref}`} item={item} guests={guests} />
            ))}
          </ul>
        )}

        {showToggles && (
          <motion.div variants={rowIn} className="mt-auto pt-1">
            <p className="text-[14px] text-black/60 mb-2">Transport for this day</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label={`Transport for ${longDate(day.date)}`}>
              {onToggleTransfer &&
                day.transfers.map((t) => {
                  const on = !removedTransfers.has(t.ref);
                  return (
                    <button key={t.ref} type="button" aria-pressed={on} onClick={() => onToggleTransfer(t.ref)} className={pill(on)}>
                      {on ? <Check size={16} aria-hidden="true" /> : <CarFront size={16} aria-hidden="true" />}
                      Private driver
                      <span className="sr-only">
                        {" "}from {t.from} to {t.to}
                      </span>
                    </button>
                  );
                })}
              {onToggleAddOn && day.addOnKinds.map((kind) => {
                const on = addOns.some((a) => a.kind === kind && a.date === day.date);
                const { text, icon: Icon } = ADD_ON[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onToggleAddOn({ kind, date: day.date })}
                    className={pill(on)}
                  >
                    {on ? <Check size={16} aria-hidden="true" /> : <Icon size={16} aria-hidden="true" />}
                    {text}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
    </li>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h3 className="text-[15px] font-semibold mb-3">{title}</h3>
      {children}
    </section>
  );
}

export default function PlanView({
  plan,
  onRequest,
  addOns = [],
  onToggleAddOn,
  removedTransfers = [],
  onToggleTransfer,
}: {
  plan: Plan;
  onRequest?: () => void;
  /** Transport add-ons chosen on the day cards; toggles show only with onToggleAddOn. */
  addOns?: TransportAddOn[];
  onToggleAddOn?: (addOn: TransportAddOn) => void;
  /** Refs of the plan's drives the guest switched off; toggles show only with onToggleTransfer. */
  removedTransfers?: string[];
  onToggleTransfer?: (ref: string) => void;
}) {
  const reduceMotion = useReducedMotion() ?? false;
  const revealClockRef = useRef(0);
  const removed = new Set(removedTransfers);
  const kept = plan.transfers.filter((t) => !removed.has(t.ref));
  // Drives the guest switched off come out of the totals too.
  const removedEur = plan.transfers.filter((t) => removed.has(t.ref)).reduce((sum, t) => sum + (t.totalEur ?? 0), 0);
  const totals = {
    ...plan.totals,
    transfersEur: plan.totals.transfersEur - removedEur,
    totalEur: plan.totals.totalEur - removedEur,
    hightunisEur: plan.totals.hightunisEur - removedEur,
  };
  // Counted from the lines, so plans saved before onRequestCount still work.
  const pendingCount = kept.filter((t) => t.totalEur === null).length;
  const travellers = plan.adults + plan.childrenAges.length;
  const sortedAddOns = [...addOns].sort((a, b) => a.date.localeCompare(b.date));
  const { cards, unplaced } = dayCards(plan, removed);
  return (
    <div className="mt-4 rounded-[28px] bg-[#f4f4f2] p-4 md:p-7">
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px] text-black/70">
        <Fact icon={CalendarDays}>
          {shortDate(plan.checkin)} – {shortDate(plan.checkout)}
        </Fact>
        <Fact icon={Users}>
          {travellers} guest{travellers === 1 ? "" : "s"}
        </Fact>
      </p>
      <p className="mt-3 max-w-[760px] text-[16px] leading-relaxed">{plan.intro}</p>

      <section className="mt-6" aria-label="Day by day">
        <ol className="flex flex-col gap-5">
          {cards.map((day) => (
            <DayCard
              key={day.key}
              day={day}
              total={plan.days.length}
              addOns={addOns}
              onToggleAddOn={onToggleAddOn}
              reduceMotion={reduceMotion}
              revealClockRef={revealClockRef}
              removedTransfers={removed}
              onToggleTransfer={onToggleTransfer}
              guests={travellers}
            />
          ))}
        </ol>
      </section>

      {unplaced.length > 0 && (
        <Section title="Also in your plan">
          <motion.ul
            variants={rise}
            initial={reduceMotion ? false : "hidden"}
            whileInView="shown"
            viewport={{ once: true, amount: 0.2 }}
            className="flex flex-col gap-2.5 rounded-[28px] bg-white border border-black/10 p-4 md:p-5"
          >
            {unplaced.map((item, i) => (
              <ItemRow key={i} item={item} guests={travellers} />
            ))}
          </motion.ul>
        </Section>
      )}

      {plan.notes.length > 0 && (
        <Section title="Good to know">
          <ul className="space-y-2 text-[15px] text-black/75">
            {plan.notes.map((n) => (
              <li key={n} className="flex gap-2.5">
                <Info size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-black/45" />
                {n}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Indicative total">
        <dl className="text-[15px] rounded-2xl bg-white px-4 py-2 md:max-w-[520px]">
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
          className="mt-6 w-full md:max-w-[520px] rounded-full bg-black text-white px-6 py-4 text-[15px] font-semibold hover:bg-black/80 transition-colors focus-visible:!rounded-full"
        >
          Request this plan
        </button>
      )}
    </div>
  );
}
