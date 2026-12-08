import type { Destination } from "./types.ts";

// The same seven rows as supabase-phase8-ai-planner.sql. Used when the
// destinations table cannot be read (migration not run yet, or Supabase
// down), and by scripts/try-search-hotels.ts, which runs without Supabase.
// The database is the source of truth: edit radii and Viator ids there.
// Viator ids come from its /destinations list (see supabase-phase9-viator.sql);
// Mahdia has none of its own, so it uses Monastir (45 km).
export const DESTINATION_SEED: Destination[] = [
  { slug: "djerba", name: "Djerba", lat: 33.82, lng: 10.95, radius_m: 30000, viator_destination_id: "27430" },
  { slug: "tunis-sidi-bou-said", name: "Tunis & Sidi Bou Said", lat: 36.85, lng: 10.25, radius_m: 25000, viator_destination_id: "30157" },
  { slug: "hammamet", name: "Hammamet", lat: 36.4, lng: 10.6, radius_m: 20000, viator_destination_id: "4457" },
  { slug: "sousse", name: "Sousse", lat: 35.83, lng: 10.63, radius_m: 20000, viator_destination_id: "4466" },
  { slug: "mahdia", name: "Mahdia", lat: 35.504, lng: 11.062, radius_m: 15000, viator_destination_id: "24335" },
  { slug: "tozeur", name: "Tozeur", lat: 33.92, lng: 8.13, radius_m: 60000, viator_destination_id: "50631" },
  { slug: "sahara", name: "Sahara (Douz & Ksar Ghilane)", lat: 33.22, lng: 9.33, radius_m: 60000, viator_destination_id: "50632" },
];

const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Finds a destination by slug, or failing that by name ("Djerba", "sidi bou
 * said", "Tunis"). The model is told to use slugs; this is the safety net.
 */
export function findDestination<D extends Destination>(list: D[], query: string): D | undefined {
  const q = normalise(query);
  if (!q) return undefined;
  return (
    list.find((d) => normalise(d.slug) === q) ??
    list.find((d) => normalise(d.name) === q) ??
    list.find((d) => normalise(d.slug).includes(q) || normalise(d.name).includes(q)) ??
    list.find((d) => q.includes(normalise(d.slug).split(" ")[0]!))
  );
}
