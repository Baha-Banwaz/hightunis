// The English to translate, as the translation job sees it (the same
// candidate functions, so the same trimming and the same fingerprint).
//
// "copy": english-copy.json (the live stays and services, as their pages
// showed them) and the region guides as published from the code. Anything
// else: the file written by supabase-phase15-french-export.sql, as JSON or as
// the CSV the SQL editor downloads.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { REGION_GUIDES_MD } from "../../lib/guides/region-guides-source.ts";
import { parseRegionGuides } from "../../lib/guides/region-guides.ts";
import { estateCandidate, guideCandidate, hotelCandidate, serviceCandidate, type Candidate } from "../../lib/i18n/translate.ts";

export type Export = {
  exported_at?: string;
  guides: Record<string, unknown>[];
  hotels: Record<string, unknown>[];
  estates: Record<string, unknown>[];
  services: Record<string, unknown>[];
};

/** The one cell of the export, from a JSON file or the editor's CSV download. */
export function readExport(path: string): Export {
  const raw = readFileSync(path, "utf8").replace(/^\uFEFF/, "").trim();
  if (raw.startsWith("{")) return unwrap(JSON.parse(raw));
  if (raw.startsWith("[")) return unwrap((JSON.parse(raw) as unknown[])[0]);
  // CSV: a header line ("export"), then one quoted cell with "" for each ".
  const body = raw.slice(raw.indexOf("\n") + 1).trim();
  const cell = body.startsWith('"') ? body.slice(1, body.lastIndexOf('"')).replace(/""/g, '"') : body;
  return unwrap(JSON.parse(cell));
}

function unwrap(v: unknown): Export {
  let x = v as Record<string, unknown>;
  if (x && typeof x === "object" && "export" in x) x = (typeof x.export === "string" ? JSON.parse(x.export) : x.export) as Record<string, unknown>;
  const list = (k: string) => (Array.isArray(x[k]) ? (x[k] as Record<string, unknown>[]) : []);
  return { exported_at: x.exported_at as string | undefined, guides: list("guides"), hotels: list("hotels"), estates: list("estates"), services: list("services") };
}

const COPY = join(dirname(fileURLToPath(import.meta.url)), "english-copy.json");

export function exportFromCopy(): Export {
  const copy = JSON.parse(readFileSync(COPY, "utf8")) as { hotels: Record<string, unknown>[]; services: Record<string, unknown>[] };
  return {
    guides: parseRegionGuides(REGION_GUIDES_MD).map((g) => ({ slug: g.slug, title: g.title, heading: g.heading, meta_description: g.meta_description, body: g.body, faqs: g.faqs })),
    hotels: copy.hotels,
    // No estate is published (llms.txt lists none).
    estates: [],
    services: copy.services,
  };
}

export function candidatesOf(e: Export): Candidate[] {
  return [
    ...e.guides.map((r) => guideCandidate(r)),
    ...e.hotels.map((r) => hotelCandidate(r)),
    ...e.estates.map((r) => estateCandidate(r)),
    ...e.services.map((r) => serviceCandidate(r)),
  ];
}

export async function loadCandidates(source: string): Promise<Candidate[]> {
  return candidatesOf(source === "copy" ? exportFromCopy() : readExport(source));
}
