// Which photo a plan's day card shows when the day has no tour of its own.
// Kept apart from PlanView so it can be tested.

import type { StayLine } from "./types.ts";

/** A picture's file name without its format, so the same photo at two sizes counts once. */
const pictureKey = (url: string) =>
  (url.split(/[?#]/)[0] ?? url)
    .split("/")
    .pop()!
    .replace(/\.[a-z0-9]+$/i, "")
    .toLowerCase();

/** The stay's photos for its day cards: the main photo, then the gallery, each picture once. */
export function stayGallery(stay: Pick<StayLine, "photo" | "photos">): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const url of [stay.photo, ...(stay.photos ?? [])]) {
    if (!url) continue;
    const key = pictureKey(url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(url);
  }
  return out;
}

/**
 * Hands out the photos for a plan's quiet days, one stay at a time: a stay's
 * first quiet day shows its main photo, and each later one the next photo of
 * its gallery, so two weeks in one hotel do not show the same picture every
 * day. Starts again from the main photo once the gallery runs out.
 */
export function quietDayPhotos(): (stay: Pick<StayLine, "ref" | "photo" | "photos">) => string | null {
  const used = new Map<string, number>();
  return (stay) => {
    const gallery = stayGallery(stay);
    if (gallery.length === 0) return null;
    const n = used.get(stay.ref) ?? 0;
    used.set(stay.ref, n + 1);
    return gallery[n % gallery.length]!;
  };
}
