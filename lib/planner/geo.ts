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

/** Checks a stay's dates; returns an error for the model, or null. */
export function checkStayDates(checkin: string, checkout: string, today: string): string | null {
  const nights = nightsBetween(checkin, checkout);
  if (!Number.isFinite(nights)) return "Dates must be real dates in YYYY-MM-DD.";
  if (checkin < today) return `Check-in ${checkin} is in the past (today is ${today}).`;
  if (nights < 1) return "Check-out must be after check-in.";
  if (nights > MAX_NIGHTS) return `A single stay can be at most ${MAX_NIGHTS} nights; split it.`;
  return null;
}
