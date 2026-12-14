"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  BedDouble,
  CarFront,
  Check,
  DoorOpen,
  Moon,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  Star,
  Ticket,
  X,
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
import { quietDayPhotos } from "@/lib/planner/plan-photos";
import { Brand, brandSafe } from "@/app/components/Brand";

/*
 * The plan is content, not controls, so none of it is glass (Liquid Glass is
 * kept for the chat's floating header and composer). It is laid out like
 * Apple's grouped lists: solid white cards on a light grey ground, rows in
 * inset groups with hairline separators, hierarchy from size and weight, and
 * one prominent action, "Request this plan". Book links are secondary.
 */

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
/** The grey of Apple's grouped lists, behind the cards and inside them. */
const GROUND = "bg-[#f5f5f7]";
/** An inset group: rows on grey, inside a white card. */
const GROUP = `rounded-[18px] ${GROUND} overflow-hidden`;
/** A hairline between rows, starting after the icon, as in iOS lists. */
const SEPARATOR =
  "relative before:absolute before:top-0 before:right-0 before:left-[62px] before:h-px before:bg-black/[0.07] first:before:hidden";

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

/** A secondary action: a small white capsule on the grey row. */
function BookingTag({ bookedBy, url, name }: { bookedBy: string; url: string | null; name: string }) {
  if (bookedBy === "partner_link" && url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className={`inline-flex items-center gap-1 h-9 rounded-full bg-white px-4 text-[14px] font-semibold ${BLUE} shadow-[0_1px_2px_rgba(0,0,0,0.08)] hover:bg-[#1f4fd1] hover:text-white transition-colors focus-visible:!rounded-full`}
      >
        Book <span className="sr-only">{name} (opens in a new tab)</span>
        <ArrowUpRight size={15} strokeWidth={2.25} aria-hidden="true" />
      </a>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[13px] text-black/55">
      <Check size={14} strokeWidth={2.25} aria-hidden="true" /> <Brand /> arranges it
    </span>
  );
}

/** Short facts in one line, with a middle dot between them. */
function Facts({ children }: { children: React.ReactNode[] }) {
  const facts = children.filter(Boolean);
  if (facts.length === 0) return null;
  return (
    <p className="mt-0.5 text-[13px] leading-snug text-black/55">
      {facts.map((f, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden="true"> · </span>}
          <span className="whitespace-nowrap">{f}</span>
        </Fragment>
      ))}
    </p>
  );
}

/** A row's icon, on a small white tile. */
function Tile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className={`w-9 h-9 rounded-[10px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] flex items-center justify-center shrink-0 ${BLUE}`}>
      <Icon size={18} strokeWidth={2} aria-hidden="true" />
    </span>
  );
}

/** A price, right-aligned, with what it covers under it. */
function Price({ amount, note }: { amount: React.ReactNode; note?: React.ReactNode }) {
  return (
    <span className="text-right leading-tight">
      <span className="block text-[16px] font-semibold tabular-nums tracking-[-0.01em]">{amount}</span>
      {note && <span className="block mt-0.5 text-[12px] text-black/50">{note}</span>}
    </span>
  );
}

// --- the day cards ---------------------------------------------------------------

type DayItem =
  | { kind: "transfer"; transfer: TransferLine }
  /** removed: the guest took it off the plan; it stays in place, to be added back. */
  | { kind: "experience"; experience: ExperienceLine; removed: boolean }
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
function dayCards(
  plan: Plan,
  removed: ReadonlySet<string>,
  removedExperiences: ReadonlySet<string>,
): { cards: DayCardData[]; unplaced: DayItem[] } {
  const experience = (e: ExperienceLine): DayItem => ({ kind: "experience", experience: e, removed: removedExperiences.has(e.ref) });
  const days: (PlanDay & { number: number | null })[] = plan.days.map((d, i) => ({ ...d, number: i + 1 }));
  const lastStay = plan.stays[plan.stays.length - 1];
  const addedDeparture = !days.some((d) => d.date === plan.checkout);
  if (addedDeparture) {
    days.push({ date: plan.checkout, title: "Departure", location: lastStay?.destination ?? days[days.length - 1]?.location ?? "", activities: [], number: null });
  }
  const dates = new Set(days.map((d) => d.date));
  const stayOn = (date: string) => plan.stays.find((s) => s.checkin <= date && date < s.checkout);
  const shown = new Set<string>();
  const quietPhoto = quietDayPhotos();

  const cards = days.map((d, i): DayCardData => {
    const transfers = plan.transfers.filter((t) => t.date === d.date);
    const items: DayItem[] = [
      ...transfers.filter((t) => !removed.has(t.ref)).map((transfer) => ({ kind: "transfer" as const, transfer })),
      ...plan.experiences.filter((e) => e.date === d.date).map(experience),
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

    // The day's tour first; on a quiet day, the next photo of the hotel's
    // gallery, so a long stay does not show the same picture every day.
    const tourPhoto = items.flatMap((x) => (x.kind === "experience" && !x.removed && x.experience.photo ? [x.experience.photo] : []))[0];
    const photoStay = stay ?? (i === days.length - 1 ? lastStay : undefined);
    const photo = tourPhoto ?? (photoStay ? quietPhoto(photoStay) : null);

    return { key: `${d.date}-${i}`, number: d.number, date: d.date, title: d.title, location: d.location, activities: d.activities.slice(0, 3), items, photo, addOnKinds, transfers };
  });

  const unplaced: DayItem[] = [
    ...plan.transfers.filter((t) => !t.date || !dates.has(t.date)).map((transfer) => ({ kind: "transfer" as const, transfer })),
    ...plan.experiences.filter((e) => !e.date || !dates.has(e.date)).map(experience),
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
  shown: (delay: number = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE, delay, staggerChildren: 0.06, delayChildren: delay + 0.15 } }),
};
const rowIn = {
  hidden: { opacity: 0, y: 8 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE } },
};
const photoIn = {
  hidden: { scale: 1.08 },
  shown: { scale: 1, transition: { duration: 0.9, ease: EASE } },
};

/** An experience the guest took off the plan: its name, struck through, and a way back. */
function RemovedExperienceRow({ experience, onToggle }: { experience: ExperienceLine; onToggle?: (ref: string) => void }) {
  return (
    <motion.li variants={rowIn} className={`${SEPARATOR} flex flex-wrap items-center gap-x-3.5 gap-y-2 px-3.5 py-3 md:px-4`}>
      <span className="w-9 h-9 rounded-[10px] bg-black/[0.04] flex items-center justify-center shrink-0 text-black/35">
        <Ticket size={18} strokeWidth={2} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-[180px]">
        <p className="text-[15px] leading-snug text-black/45 line-through decoration-black/30">{experience.title}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-black/45">Removed from your plan</p>
      </div>
      {onToggle && (
        <button
          type="button"
          onClick={() => onToggle(experience.ref)}
          className={`ml-auto inline-flex items-center gap-1 h-9 rounded-full bg-white px-4 text-[14px] font-semibold ${BLUE} shadow-[0_1px_2px_rgba(0,0,0,0.08)] hover:bg-[#1f4fd1] hover:text-white transition-colors focus-visible:!rounded-full`}
        >
          <Plus size={15} strokeWidth={2.25} aria-hidden="true" />
          Add back <span className="sr-only">{experience.title}</span>
        </button>
      )}
    </motion.li>
  );
}

/** One row inside a day: an icon, what it is, a few facts, and its price or Book. */
function ItemRow({ item, guests, onToggleExperience }: { item: DayItem; guests: number; onToggleExperience?: (ref: string) => void }) {
  if (item.kind === "experience" && item.removed) return <RemovedExperienceRow experience={item.experience} onToggle={onToggleExperience} />;
  let icon: LucideIcon;
  let title: React.ReactNode;
  /** A second line under the title: the room a hotel price is for. */
  let subtitle: React.ReactNode = null;
  let facts: React.ReactNode[] = [];
  let side: React.ReactNode = null;

  switch (item.kind) {
    case "transfer": {
      const t = item.transfer;
      icon = CarFront;
      title = (
        <>
          {t.from} <span aria-hidden="true">→</span>
          <span className="sr-only">to</span> {t.to}
        </>
      );
      facts = [hours(t.durationMinutes), `${t.vehicles > 1 ? `${t.vehicles} × ` : ""}private ${t.vehicle}`];
      side = t.totalEur === null ? <Price amount={<span className="text-[14px] font-medium text-black/60">Price on request</span>} /> : <Price amount={eur(t.totalEur)} />;
      break;
    }
    case "experience": {
      const e = item.experience;
      icon = Ticket;
      title = e.title;
      facts = [
        e.duration,
        e.rating !== null ? (
          <>
            <Star size={12} aria-hidden="true" className="inline -mt-0.5 mr-1 fill-current" />
            {e.rating.toFixed(1)}
            {e.reviews ? ` (${e.reviews.toLocaleString("en-GB")})` : ""}
          </>
        ) : null,
      ];
      side = (
        <>
          {e.priceForParty ? (
            // Viator's own price for this party and day: the total they will see.
            <Price amount={eurExact(e.totalEur)} note={`for ${guests} guest${guests === 1 ? "" : "s"}`} />
          ) : (
            <Price
              amount={
                <>
                  <span className="text-[12px] font-normal text-black/50">from </span>
                  {eurExact(e.fromPriceEur)}
                </>
              }
              note="per person"
            />
          )}
          <BookingTag bookedBy={e.bookedBy} url={e.url} name={e.title} />
          {onToggleExperience && (
            <button
              type="button"
              onClick={() => onToggleExperience(e.ref)}
              aria-label={`Remove ${e.title} from your plan`}
              title="Remove from your plan"
              className="w-9 h-9 rounded-full bg-black/[0.05] flex items-center justify-center text-black/55 hover:bg-black/[0.1] hover:text-black transition-colors focus-visible:!rounded-full"
            >
              <X size={16} strokeWidth={2.25} aria-hidden="true" />
            </button>
          )}
        </>
      );
      break;
    }
    case "checkin": {
      const s = item.stay;
      icon = BedDouble;
      title = s.name;
      // The booking page lists every room; the price here is for this one.
      subtitle = s.room ? brandSafe(s.room) : null;
      facts = [
        `${s.nights} night${s.nights === 1 ? "" : "s"}`,
        s.board,
        s.refundable === true ? "Free cancellation" : s.refundable === false ? "Non-refundable" : null,
        s.kind === "partner" ? (
          <>
            <Brand /> partner
          </>
        ) : null,
      ];
      side = (
        <>
          <Price amount={eur(s.totalEur)} note={s.payLocallyEur > 0 ? `+ ${eur(s.payLocallyEur)} at the hotel` : undefined} />
          <BookingTag bookedBy={s.bookedBy} url={s.bookingUrl} name={s.name} />
        </>
      );
      break;
    }
    case "night":
      icon = Moon;
      title = (
        <>
          <span className="font-normal text-black/55">Night at </span>
          {item.stay.name}
        </>
      );
      break;
    case "checkout":
      icon = DoorOpen;
      title = (
        <>
          <span className="font-normal text-black/55">Check out of </span>
          {item.stay.name}
        </>
      );
      break;
  }

  return (
    <motion.li variants={rowIn} className={`${SEPARATOR} flex flex-wrap items-center gap-x-3.5 gap-y-3 px-3.5 py-3.5 md:px-4`}>
      <Tile icon={icon} />
      <div className="min-w-0 flex-1 basis-[180px]">
        <p className="text-[15px] font-semibold leading-snug tracking-[-0.01em]">{title}</p>
        {subtitle && <p className="mt-0.5 text-[13px] leading-snug text-black/75">{subtitle}</p>}
        <Facts>{facts}</Facts>
      </div>
      {side && <div className="flex items-center gap-3 ml-auto">{side}</div>}
    </motion.li>
  );
}

/** A transport choice for the day, switched on or off, as an iOS settings row. */
function SwitchRow({
  on,
  onToggle,
  icon,
  label,
  detail,
}: {
  on: boolean;
  onToggle: () => void;
  icon: LucideIcon;
  label: string;
  detail: React.ReactNode;
}) {
  return (
    <li className={SEPARATOR}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={onToggle}
        className="w-full flex items-center gap-3.5 px-3.5 md:px-4 py-3 text-left hover:bg-black/[0.025] transition-colors focus-visible:!outline-offset-[-3px]"
      >
        <Tile icon={icon} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug tracking-[-0.01em]">{label}</span>
          <span className="block mt-0.5 text-[13px] leading-snug text-black/55">{detail}</span>
        </span>
        <span
          aria-hidden="true"
          className={`relative shrink-0 w-[46px] h-[28px] rounded-full transition-colors duration-200 ${on ? "bg-[#1f4fd1]" : "bg-black/[0.14]"}`}
        >
          <span
            className={`absolute top-[2px] left-[2px] w-6 h-6 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] transition-transform duration-200 ease-out ${
              on ? "translate-x-[18px]" : ""
            }`}
          />
        </span>
      </button>
    </li>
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
  onToggleExperience,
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
  onToggleExperience?: (ref: string) => void;
}) {
  // The <li> never moves, and is what is watched: watching the moving card
  // made it flicker at the edge, its own movement pushing it in and out.
  // Once: a card that has risen stays. Hiding cards again as they left the
  // view made every scroll through a long plan re-run their animations
  // (React renders and per-frame style work for each card and row), which
  // was the planner's lag, and scrolling back showed blank gaps.
  const ref = useRef<HTMLLIElement>(null);
  const [reveal, setReveal] = useState({ inView: false, delay: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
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
  const drives = onToggleTransfer ? day.transfers : [];
  const kinds = onToggleAddOn ? day.addOnKinds : [];
  const heading = day.number ? `Day ${day.number}` : "Departure";

  return (
    <li ref={ref} aria-label={day.number ? `Day ${day.number} of ${total}, ${longDate(day.date)}` : `Departure, ${longDate(day.date)}`}>
      <motion.div
        variants={rise}
        custom={delay}
        initial={reduceMotion ? false : "hidden"}
        animate={reduceMotion || inView ? "shown" : "hidden"}
        className="rounded-[24px] bg-white overflow-hidden md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]"
      >
        {/* The photo fills its column but never sets the card's height. */}
        <div className="relative overflow-hidden h-48 sm:h-56 md:h-auto md:min-h-[300px]">
          <motion.div variants={photoIn} className="absolute inset-0">
            <Photo src={day.photo} alt="" className="h-full" fallback={SEA} />
          </motion.div>
        </div>

        <div className="p-5 md:p-7 flex flex-col gap-5 min-w-0">
          <div>
            <p className="text-[13px] leading-snug">
              <span className={`font-semibold ${BLUE}`}>{heading}</span>
              <span className="text-black/50">
                {" · "}
                {longDate(day.date)}
                {day.location ? ` · ${day.location}` : ""}
              </span>
            </p>
            <h4 className="mt-1.5 text-[24px] md:text-[28px] font-semibold tracking-[-0.025em] leading-[1.12]">{brandSafe(day.title)}</h4>
            {day.activities.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-[15px] leading-relaxed text-black/70">
                {day.activities.map((a) => (
                  <li key={a} className="flex gap-3">
                    <span aria-hidden="true" className="mt-[10px] w-[5px] h-[5px] rounded-full bg-[#1f4fd1] shrink-0" />
                    {brandSafe(a)}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {day.items.length > 0 && (
            <ul className={GROUP}>
              {day.items.map((item) => (
                <ItemRow
                  key={`${item.kind}-${"stay" in item ? item.stay.ref : item.kind === "transfer" ? item.transfer.ref : item.experience.ref}`}
                  item={item}
                  guests={guests}
                  onToggleExperience={onToggleExperience}
                />
              ))}
            </ul>
          )}

          {drives.length + kinds.length > 0 && (
            <motion.div variants={rowIn} className="mt-auto">
              <p className="px-1 mb-2 text-[13px] font-semibold text-black/50">Transport</p>
              <ul className={GROUP} role="group" aria-label={`Transport for ${longDate(day.date)}`}>
                {drives.map((t) => (
                  <SwitchRow
                    key={t.ref}
                    on={!removedTransfers.has(t.ref)}
                    onToggle={() => onToggleTransfer?.(t.ref)}
                    icon={CarFront}
                    label="Private driver"
                    detail={
                      <>
                        {t.from} <span aria-hidden="true">→</span>
                        <span className="sr-only">to</span> {t.to}
                      </>
                    }
                  />
                ))}
                {kinds.map((kind) => (
                  <SwitchRow
                    key={kind}
                    on={addOns.some((a) => a.kind === kind && a.date === day.date)}
                    onToggle={() => onToggleAddOn?.({ kind, date: day.date })}
                    icon={ADD_ON[kind].icon}
                    label={ADD_ON[kind].text}
                    detail={
                      <>
                        <Brand /> quotes it with your plan
                      </>
                    }
                  />
                ))}
              </ul>
            </motion.div>
          )}
        </div>
      </motion.div>
    </li>
  );
}

/** A white card on the grey ground, for the parts after the days. */
function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-[24px] bg-white p-5 md:p-7 ${className}`}>
      <h3 className="text-[19px] font-semibold tracking-[-0.02em]">{title}</h3>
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
  removedExperiences = [],
  onToggleExperience,
  onAddExperiences,
  addDisabled = false,
}: {
  plan: Plan;
  onRequest?: () => void;
  /** Transport add-ons chosen on the day cards; toggles show only with onToggleAddOn. */
  addOns?: TransportAddOn[];
  onToggleAddOn?: (addOn: TransportAddOn) => void;
  /** Refs of the plan's drives the guest switched off; toggles show only with onToggleTransfer. */
  removedTransfers?: string[];
  onToggleTransfer?: (ref: string) => void;
  /** Refs of the plan's experiences the guest removed; remove buttons show only with onToggleExperience. */
  removedExperiences?: string[];
  onToggleExperience?: (ref: string) => void;
  /** Asks the concierge for more experiences; the card shows only with it. */
  onAddExperiences?: () => void;
  /** While the concierge is replying. */
  addDisabled?: boolean;
}) {
  const reduceMotion = useReducedMotion() ?? false;
  const revealClockRef = useRef(0);
  const removed = new Set(removedTransfers);
  const removedExp = new Set(removedExperiences);
  const kept = plan.transfers.filter((t) => !removed.has(t.ref));
  // Drives switched off and experiences removed come out of the totals too.
  const cents = (n: number) => Math.round(n * 100) / 100;
  const removedEur = plan.transfers.filter((t) => removed.has(t.ref)).reduce((sum, t) => sum + (t.totalEur ?? 0), 0);
  const removedExpEur = plan.experiences.filter((e) => removedExp.has(e.ref)).reduce((sum, e) => sum + e.totalEur, 0);
  const totals = {
    ...plan.totals,
    transfersEur: cents(plan.totals.transfersEur - removedEur),
    experiencesEur: cents(plan.totals.experiencesEur - removedExpEur),
    totalEur: cents(plan.totals.totalEur - removedEur - removedExpEur),
    hightunisEur: cents(plan.totals.hightunisEur - removedEur),
    partnerLinksEur: cents(plan.totals.partnerLinksEur - removedExpEur),
  };
  // Counted from the lines, so plans saved before onRequestCount still work.
  const pendingCount = kept.filter((t) => t.totalEur === null).length;
  const travellers = plan.adults + plan.childrenAges.length;
  const sortedAddOns = [...addOns].sort((a, b) => a.date.localeCompare(b.date));
  const { cards, unplaced } = dayCards(plan, removed, removedExp);
  return (
    <div className={`mt-5 rounded-[32px] ${GROUND} p-2 md:p-2.5 flex flex-col gap-2 md:gap-2.5`}>
      <div className="px-4 pt-4 pb-3 md:px-6 md:pt-6 md:pb-4">
        <p className="text-[13px] font-semibold text-black/50">
          {shortDate(plan.checkin)} – {shortDate(plan.checkout)} · {travellers} guest{travellers === 1 ? "" : "s"}
        </p>
        <p className="mt-2 max-w-[760px] text-[17px] md:text-[19px] leading-[1.45] tracking-[-0.012em] text-black/85">{brandSafe(plan.intro)}</p>
      </div>

      <section aria-label="Day by day">
        <ol className="flex flex-col gap-2 md:gap-2.5">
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
              onToggleExperience={onToggleExperience}
              guests={travellers}
            />
          ))}
        </ol>
      </section>

      {onAddExperiences && (
        <section className="rounded-[24px] bg-white p-5 md:p-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div className="min-w-0 flex-1 basis-[240px]">
            <h3 className="text-[19px] font-semibold tracking-[-0.02em]">Want more to do?</h3>
            <p className="mt-1 text-[15px] leading-relaxed text-black/60">The concierge can add more experiences to your days and keep the rest of your plan.</p>
          </div>
          <button
            type="button"
            onClick={onAddExperiences}
            disabled={addDisabled}
            className={`inline-flex items-center gap-1.5 h-11 rounded-full ${GROUND} px-5 text-[15px] font-semibold ${BLUE} hover:bg-[#1f4fd1] hover:text-white disabled:opacity-50 disabled:pointer-events-none transition-colors focus-visible:!rounded-full`}
          >
            <Plus size={17} strokeWidth={2.25} aria-hidden="true" />
            Add more experiences
          </button>
        </section>
      )}

      {unplaced.length > 0 && (
        <Card title="Also in your plan">
          <motion.ul
            variants={rise}
            initial={reduceMotion ? false : "hidden"}
            whileInView="shown"
            viewport={{ once: true, amount: 0.2 }}
            className={`mt-4 ${GROUP}`}
          >
            {unplaced.map((item, i) => (
              <ItemRow key={i} item={item} guests={travellers} onToggleExperience={onToggleExperience} />
            ))}
          </motion.ul>
        </Card>
      )}

      {plan.notes.length > 0 && (
        <Card title="Good to know">
          <ul className="mt-3 space-y-2 text-[15px] leading-relaxed text-black/70">
            {plan.notes.map((n) => (
              <li key={n} className="flex gap-3">
                <span aria-hidden="true" className="mt-[10px] w-[5px] h-[5px] rounded-full bg-black/30 shrink-0" />
                {brandSafe(n)}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Indicative total" className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-x-12">
        <div className="md:row-start-2">
          <dl className="mt-3 text-[15px]">
            {(
              [
                ["Stays", totals.staysEur, false],
                ["Transfers", totals.transfersEur, pendingCount > 0],
                ["Experiences", totals.experiencesEur, false],
              ] as const
            )
              .filter(([, v, pending]) => v > 0 || pending)
              .map(([k, v, pending]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5 border-b border-black/[0.07]">
                  <dt className="text-black/70">{k}</dt>
                  <dd className="tabular-nums font-medium">{v > 0 ? `${eur(v)}${pending ? " + on request" : ""}` : "On request"}</dd>
                </div>
              ))}
            {sortedAddOns.length > 0 && (
              <div className="flex justify-between gap-4 py-2.5 border-b border-black/[0.07]">
                <dt className="text-black/70">{`Transport add-ons (${sortedAddOns.length})`}</dt>
                <dd className="font-medium">On request</dd>
              </div>
            )}
          </dl>
          {/* Each sentence is its own span with one string: when the browser
              translates the page, React then replaces the sentence whole
              instead of inserting text beside nodes the translator swapped
              out (which crashed the page on toggling an add-on). */}
          <p className="mt-3 text-[12px] text-black/50 leading-relaxed">
            {[
              pendingCount > 0 &&
                `${pendingCount === 1 ? "The transfer marked price on request is" : "Transfers marked price on request are"} not in the total; HighTunis quotes ${pendingCount === 1 ? "it" : "them"} when confirming your plan.`,
              sortedAddOns.length > 0 && "Transport add-ons are quoted by HighTunis too.",
              totals.payLocallyEur > 0 && `Plus ${eur(totals.payLocallyEur)} in local taxes paid at the hotels.`,
              totals.partnerLinksEur > 0 && `Items marked Book (${eur(totals.partnerLinksEur)}) are booked and paid directly with our partners.`,
              totals.partnerLinksEur > 0 &&
                "Book opens the partner's checkout for the room in your plan; prices can change until you book, and experience pages may show them in your own currency.",
              totals.hightunisEur > 0 &&
                `HighTunis arranges ${totals.partnerLinksEur > 0 ? `the rest (${eur(totals.hightunisEur)})` : "all of it"} and confirms availability and price with you before anything is booked.`,
              "Prices are indicative until confirmed.",
            ]
              .filter((s): s is string => Boolean(s))
              .map((s) => (
                // Keyed by the whole sentence: a changed sentence is replaced,
                // not edited, so it stays right when the page is translated.
                <span key={s}>
                  {brandSafe(s)}{" "}
                </span>
              ))}
          </p>
        </div>

        <div className="mt-6 md:mt-0 md:row-start-2 flex flex-col justify-end">
          <dl>
            <div>
              <dt className="text-[13px] font-semibold text-black/50">Total</dt>
              <dd className="mt-1 text-[40px] md:text-[48px] font-semibold tracking-[-0.035em] leading-none tabular-nums">
                {totals.totalEur > 0 ? eur(totals.totalEur) : "On request"}
              </dd>
            </div>
          </dl>
          {onRequest && (
            // The one prominent action in the plan.
            <button
              type="button"
              onClick={onRequest}
              className="mt-5 w-full h-[54px] rounded-full bg-black text-white text-[16px] font-semibold tracking-[-0.01em] hover:bg-black/85 active:scale-[0.99] transition focus-visible:!rounded-full"
            >
              Request this plan
            </button>
          )}
        </div>
      </Card>
    </div>
  );
}
