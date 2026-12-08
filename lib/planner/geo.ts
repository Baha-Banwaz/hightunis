const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance in metres. */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Whole nights between two YYYY-MM-DD dates, or NaN if either is invalid. */
export function nightsBetween(checkin: string, checkout: string): number {
  const a = Date.parse(`${checkin}T00:00:00Z`);
  const b = Date.parse(`${checkout}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Money to two decimals, without float noise like 1179.9999999. */
export function roundEur(value: number): number {
  return Math.round(value * 100) / 100;
}

export const MAX_NIGHTS = 30;

/**
 * The first date on or after today with the same month and day: what a guest
 * means by "1 June" with no year. Null when there is none to suggest (29
 * February in a common year, or a malformed date).
 */
export function nextOccurrence(date: string, today: string): string | null {
  const monthDay = date.slice(4);
  for (let year = Number(today.slice(0, 4)); year <= Number(today.slice(0, 4)) + 4; year++) {
    const candidate = `${year}${monthDay}`;
    const parsed = Date.parse(`${candidate}T00:00:00Z`);
    if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== candidate) continue;
    if (candidate >= today) return candidate;
  }
  return null;
}

/** Checks a stay's dates; returns an error for the model, or null. */
export function checkStayDates(checkin: string, checkout: string, today: string): string | null {
  const nights = nightsBetween(checkin, checkout);
  if (!Number.isFinite(nights)) return "Dates must be real dates in YYYY-MM-DD.";
  if (checkin < today) {
    const next = nextOccurrence(checkin, today);
    return next
      ? `Check-in ${checkin} is in the past (today is ${today}). A date the guest gave without a year means its next occurrence: use ${next}, and move check-out by the same number of years.`
      : `Check-in ${checkin} is in the past (today is ${today}).`;
  }
  if (nights < 1) return "Check-out must be after check-in.";
  if (nights > MAX_NIGHTS) return `A single stay can be at most ${MAX_NIGHTS} nights; split it.`;
  return null;
}

const MAX_EXPERIENCE_DAYS = 30;

/** Checks an experience search's optional days; returns an error for the model, or null. */
export function checkExperienceDates(from: string | undefined, to: string | undefined, today: string): string | null {
  if (!from) return to ? "Give from as well as to, or neither." : null;
  const last = to ?? from;
  const span = nightsBetween(from, last);
  if (!Number.isFinite(span)) return "Dates must be real dates in YYYY-MM-DD.";
  if (from < today) {
    const next = nextOccurrence(from, today);
    return next
      ? `From ${from} is in the past (today is ${today}). A date the guest gave without a year means its next occurrence: use ${next}, and move to by the same number of years.`
      : `From ${from} is in the past (today is ${today}).`;
  }
  if (span < 0) return "To must be on or after from.";
  if (span > MAX_EXPERIENCE_DAYS) return `Search at most ${MAX_EXPERIENCE_DAYS} days at a time.`;
  return null;
}
