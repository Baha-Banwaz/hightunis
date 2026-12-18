// The French text of the site's own rows: the stays, the region guides, our
// estates and the agency services. Written by Claude for "Translate to
// French" in Admin, the nightly job and `npm run translate:fr`
// (translate-job.ts runs it against the database).
//
// What it does, row by row:
// - A fingerprint of the English (sourceHash) is stored with the French, so
//   a row is translated again only when its English changed.
// - A row a person marked "reviewed" is never overwritten; when its English
//   changes it becomes "stale" for that person to look at.
// - A stay's description comes from Nuitee in French first; Claude is used
//   when Nuitee's answer is empty or not French.
// - Facility names are translated once: names already translated on another
//   stay are reused, and only new ones go to Claude.
// - Every answer is checked before it is saved (numbers, names, links,
//   structure, lengths, no first-person claims). A failed check is sent back
//   once with the problems listed; a second failure leaves the row as it was.
//
// Pure: the database, Claude and Nuitee are passed in, so all of it is
// tested with fakes (translate.test.ts).

import { createHash } from "node:crypto";
import { guideSlugFr } from "./locales.ts";

/** Plenty for translation, and much cheaper than the planner's model. */
export const TRANSLATION_MODEL = "claude-sonnet-5-5";

export type Entity = "guide" | "hotel" | "estate" | "service";
/** The order a run takes them in: the two guides first, then the stays. */
export const ENTITIES: readonly Entity[] = ["guide", "hotel", "estate", "service"];

export type Faq = { q: string; a: string };

// ---------------------------------------------------------------------------
// The English of each kind of row, as it is fingerprinted and translated.

export type HotelEnglish = {
  description: string[];
  facilities: string[];
  seo_title: string | null;
  seo_description: string | null;
  guide: { best_for: string; body: string; good_to_know: string[]; faqs: Faq[] } | null;
};
export type GuideEnglish = { title: string; heading: string; meta_description: string; body: string; faqs: Faq[] };
export type EstateEnglish = { description: string; seo_title: string | null; seo_description: string | null };
export type ServiceEnglish = { title: string; description: string | null };

type Common = {
  /** The row's key in its table: the slug of a stay or guide, the id of an estate or service. */
  key: string;
  /** For the page addresses (stays, estates, guides). */
  slug: string | null;
  /** What Admin and the log call it. */
  label: string;
  fr_status: string | null;
  fr_source_hash: string | null;
};

export type Candidate =
  | (Common & {
      entity: "hotel";
      name: string;
      place: string | null;
      liteapiId: string | null;
      english: HotelEnglish;
      /** facilities_fr as stored, for reusing facility names. */
      facilitiesFr: string[] | null;
    })
  | (Common & { entity: "guide"; english: GuideEnglish })
  | (Common & { entity: "estate"; name: string; place: string | null; english: EstateEnglish })
  | (Common & { entity: "service"; english: ServiceEnglish });

/** "hotel:dar-el-jeld-hotel-and-spa": how a row is named in skip lists and results. */
export const rowId = (c: Pick<Candidate, "entity" | "key">): string => `${c.entity}:${c.key}`;

const str = (v: unknown): string => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : "");
const strOrNull = (v: unknown): string | null => str(v) || null;
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const faqList = (v: unknown): Faq[] =>
  (Array.isArray(v) ? v : [])
    .map((f) => (f && typeof f === "object" ? { q: str((f as Faq).q), a: str((f as Faq).a) } : { q: "", a: "" }))
    .filter((f) => f.q && f.a);

type Row = Record<string, unknown>;

/** A row of public.hotels as a candidate. */
export function hotelCandidate(row: Row): Candidate {
  const body = str(row.guide_body);
  const slug = str(row.slug);
  return {
    entity: "hotel",
    key: slug,
    slug,
    label: str(row.name) || slug,
    name: str(row.name),
    place: strOrNull(row.city),
    liteapiId: strOrNull(row.liteapi_id),
    fr_status: strOrNull(row.fr_status),
    fr_source_hash: strOrNull(row.fr_source_hash),
    facilitiesFr: Array.isArray(row.facilities_fr) ? (row.facilities_fr as unknown[]).map(str) : null,
    english: {
      description: strList(row.description),
      facilities: strList(row.facilities),
      seo_title: strOrNull(row.seo_title),
      seo_description: strOrNull(row.seo_description),
      guide: body
        ? { best_for: str(row.guide_best_for), body, good_to_know: strList(row.guide_good_to_know), faqs: faqList(row.guide_faqs) }
        : null,
    },
  };
}

/** A row of public.guides. */
export function guideCandidate(row: Row): Candidate {
  const slug = str(row.slug);
  return {
    entity: "guide",
    key: slug,
    slug,
    label: str(row.title) || slug,
    fr_status: strOrNull(row.fr_status),
    fr_source_hash: strOrNull(row.fr_source_hash),
    english: {
      title: str(row.title),
      heading: str(row.heading),
      meta_description: str(row.meta_description),
      body: str(row.body),
      faqs: faqList(row.faqs),
    },
  };
}

/** A row of public.properties (our own estates). */
export function estateCandidate(row: Row): Candidate {
  return {
    entity: "estate",
    key: str(row.id),
    slug: strOrNull(row.slug),
    label: str(row.name) || str(row.slug),
    name: str(row.name),
    place: strOrNull(row.location),
    fr_status: strOrNull(row.fr_status),
    fr_source_hash: strOrNull(row.fr_source_hash),
    english: { description: str(row.description), seo_title: strOrNull(row.seo_title), seo_description: strOrNull(row.seo_description) },
  };
}

/** A row of public.services. */
export function serviceCandidate(row: Row): Candidate {
  return {
    entity: "service",
    key: str(row.id),
    slug: null,
    label: str(row.title) || str(row.id),
    fr_status: strOrNull(row.fr_status),
    fr_source_hash: strOrNull(row.fr_source_hash),
    english: { title: str(row.title), description: strOrNull(row.description) },
  };
}

/** Whether a row has any English to translate. */
export function hasEnglish(c: Candidate): boolean {
  switch (c.entity) {
    case "hotel": {
      const e = c.english;
      return e.description.length > 0 || e.facilities.length > 0 || !!e.seo_title || !!e.seo_description || !!e.guide;
    }
    case "guide":
      return !!c.english.body;
    case "estate":
      return !!c.english.description;
    case "service":
      return !!c.english.title;
  }
}

// ---------------------------------------------------------------------------
// Fingerprints and the status rules.

function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object") {
    const entries = Object.entries(v as Row)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${stableJson(x)}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

/** A fingerprint of the English a translation was made from. */
export function sourceHash(english: unknown): string {
  return createHash("sha256").update(stableJson(english)).digest("hex").slice(0, 32);
}

export type Decision = "translate" | "mark-stale" | "keep";

/**
 * What to do with a row:
 * - reviewed by a person: kept; if its English changed since, marked stale
 *   (never overwritten). Without a stored fingerprint there is no telling,
 *   so it is kept.
 * - stale: kept until a person reviews it again.
 * - machine: translated again only when its English changed.
 * - never translated: translated.
 */
export function decide(status: string | null, storedHash: string | null, hash: string): Decision {
  if (status === "reviewed") return storedHash && storedHash !== hash ? "mark-stale" : "keep";
  if (status === "stale") return "keep";
  if (status === "machine" && storedHash === hash) return "keep";
  return "translate";
}

// ---------------------------------------------------------------------------
// Checks.

/** The numbers in a text, as digit strings without leading zeros ("15:00" -> 15; "9,2" -> 9, 2). Zero is ignored. */
export function numbersIn(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(/\d+/g)) {
    const n = m[0].replace(/^0+/, "");
    if (n) out.add(n);
  }
  return out;
}

const FR_MARKERS = new Set(["le", "la", "les", "des", "du", "et", "est", "une", "avec", "pour", "dans", "sur", "aux", "vous", "sont", "qui", "au", "de", "à", "l", "d", "votre", "vos", "chambres", "plage"]);
const EN_MARKERS = new Set(["the", "and", "is", "with", "for", "of", "to", "are", "you", "this", "from", "which", "an", "its", "at", "your", "rooms", "beach", "offers"]);

/** A word count: French text has many more French little words than English ones. */
export function looksFrench(text: string): boolean {
  const words = text.toLowerCase().match(/[a-zàâäçéèêëîïôöûùüÿœæ]+/g) ?? [];
  let fr = 0;
  let en = 0;
  for (const w of words) {
    if (FR_MARKERS.has(w)) fr++;
    else if (EN_MARKERS.has(w)) en++;
  }
  return fr >= 3 && fr >= en * 2;
}

/** Nuitee's French description, when it is real French: not empty, not the English again. */
export function acceptNuiteeFrench(french: readonly string[] | null | undefined, english: readonly string[]): string[] | null {
  // Nuitee's stock booking line, in French ("Réservez dès maintenant !").
  const paragraphs = (french ?? []).map(str).filter((p) => p && !/^r[ée]servez\b.*!$/i.test(p));
  if (!paragraphs.length) return null;
  const flat = (list: readonly string[]) => list.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
  if (flat(paragraphs) === flat(english)) return null;
  return looksFrench(paragraphs.join(" ")) ? paragraphs : null;
}

/** Link addresses in Markdown, sorted: "[text](/listings/x)" -> "/listings/x". */
export function linksIn(md: string): string[] {
  return [...md.matchAll(/\]\(\s*([^)\s]+)\s*\)/g)].map((m) => m[1]!).sort();
}

/**
 * The shape of a Markdown text: its blocks (split by blank lines) and, in
 * each, the kind of every line ("## " heading, "- " item, "| " table row with
 * its cell count). Lines of one paragraph count as one, so wrapping a
 * sentence differently is not a change of shape.
 */
export function structureOf(md: string): string[] {
  return md
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => {
      const kinds: string[] = [];
      for (const raw of block.split("\n")) {
        const line = raw.trim();
        if (!line) continue;
        const kind = /^\|.*\|$/.test(line)
          ? `table${line.split("|").length - 2}`
          : /^#{1,6}\s/.test(line)
            ? `h${line.match(/^#+/)![0].length}`
            : /^[-*]\s/.test(line)
              ? "li"
              : /^\d+[.)]\s/.test(line)
                ? "ol"
                : "p";
        if (!(kind === "p" && kinds[kinds.length - 1] === "p")) kinds.push(kind);
      }
      return kinds.join(" ");
    })
    .filter(Boolean);
}

const FIRST_PERSON_FR = /\b(nous\s+(avons|y\s+avons)\s+(séjourné|testé|visité|dormi|passé)|j['’]ai\s+(séjourné|testé|visité|dormi|passé))/i;
const FIRST_PERSON_EN = /\b(we|I)\s+(have\s+)?(stayed|tested|visited|slept|spent)\b/i;

/** A meta description: long enough to say something, short enough to show whole in results. */
export const META_LENGTH = { min: 140, max: 160 } as const;

// ---------------------------------------------------------------------------
// The fields one request translates.

type FieldValue = string | string[] | Faq[];
type FieldKind =
  | "text" // a short text
  | "markdown" // paragraphs, lists, tables and links
  | "paragraphs" // a description, paragraph by paragraph ("## " marks a heading)
  | "list" // a list, item for item
  | "facilities" // facility names, item for item
  | "faqs"
  | "meta" // a meta description, 140-160 characters
  | "title"; // an SEO title, keeping its " | HighTunis" ending

export type Field = {
  key: string;
  kind: FieldKind;
  value: FieldValue;
  /** Characters for a text, items for a list (the database's limits). */
  max: number;
  /** An SEO override: on a second failure it is left out and the French template is used instead. */
  droppable?: boolean;
};

/** A field's text, for the number, name and language checks; anything malformed reads as nothing. */
const textOf = (v: unknown): string =>
  typeof v === "string"
    ? v
    : Array.isArray(v)
      ? v.map((x) => (typeof x === "string" ? x : x && typeof x === "object" ? `${str((x as Faq).q)}\n${str((x as Faq).a)}` : "")).join("\n")
      : "";

export type Issue = { key: string; message: string; droppable: boolean };

/** What is wrong with Claude's answer for these fields, if anything. */
export function checkAnswer(fields: readonly Field[], answer: unknown, name: string | null): Issue[] {
  const issues: Issue[] = [];
  const out = answer && typeof answer === "object" && !Array.isArray(answer) ? (answer as Row) : null;
  if (!out) return [{ key: "*", message: "The answer is not a JSON object.", droppable: false }];
  const add = (f: Field | null, message: string) => issues.push({ key: f?.key ?? "*", message, droppable: !!f?.droppable });

  for (const f of fields) {
    const v = out[f.key];
    if (typeof f.value === "string") {
      if (typeof v !== "string" || !v.trim()) {
        add(f, `"${f.key}" is missing or empty.`);
        continue;
      }
      const fr = v.trim();
      if (fr.length > f.max) add(f, `"${f.key}" is ${fr.length} characters; at most ${f.max}.`);
      if (f.kind === "meta" && (fr.length < META_LENGTH.min || fr.length > META_LENGTH.max))
        add(f, `"${f.key}" is ${fr.length} characters; it must be ${META_LENGTH.min} to ${META_LENGTH.max}.`);
      if (f.kind === "title") {
        const ending = / \| HighTunis$/.test(f.value) ? " | HighTunis" : null;
        if (ending && !fr.endsWith(ending)) add(f, `"${f.key}" must end with "${ending}", as the English does.`);
      }
      if (f.kind === "markdown") {
        if (linksIn(fr).join(" ") !== linksIn(f.value).join(" "))
          add(f, `"${f.key}" must keep every link address exactly as in the English, the same number of times: ${linksIn(f.value).join(", ") || "none"}.`);
        if (structureOf(fr).join("|") !== structureOf(f.value).join("|"))
          add(f, `"${f.key}" must keep the English structure: the same paragraphs, headings, list items and table rows, in the same order.`);
      }
    } else {
      if (!Array.isArray(v)) {
        add(f, `"${f.key}" must be a list.`);
        continue;
      }
      if (v.length !== f.value.length) {
        add(f, `"${f.key}" has ${v.length} items; it must have ${f.value.length}, one for each English item, in order.`);
        continue;
      }
      if (f.kind === "faqs") {
        if (v.some((x) => !x || typeof x !== "object" || !str((x as Faq).q) || !str((x as Faq).a))) add(f, `Every item of "${f.key}" needs a question and an answer.`);
      } else if (v.some((x) => typeof x !== "string" || !x.trim())) {
        add(f, `Every item of "${f.key}" must be a non-empty text.`);
      } else if (f.kind === "paragraphs") {
        const english = f.value as string[];
        const bad = (v as string[]).findIndex((p, i) => p.trim().startsWith("## ") !== english[i]!.startsWith("## "));
        if (bad >= 0) add(f, `Item ${bad + 1} of "${f.key}": a paragraph starting with "## " is a heading and keeps the "## "; the others don't get one.`);
      }
      if (f.kind !== "faqs" && v.some((x) => typeof x === "string" && x.trim().length > (f.kind === "facilities" ? 200 : 4000)))
        add(f, `An item of "${f.key}" is far too long.`);
    }
    // Numbers: every English number in the French, and none added.
    const en = numbersIn(textOf(f.value));
    const fr = numbersIn(textOf(v));
    const missing = [...en].filter((n) => !fr.has(n));
    const added = [...fr].filter((n) => !en.has(n));
    if (missing.length) add(f, `"${f.key}" lost these numbers: ${missing.join(", ")}. Copy every number as digits.`);
    if (added.length) add(f, `"${f.key}" has numbers the English doesn't: ${added.join(", ")}. Add none.`);
  }

  const englishAll = fields.map((f) => textOf(f.value)).join("\n");
  const frenchAll = fields.map((f) => textOf(out[f.key])).join("\n");
  if (name && englishAll.toLowerCase().includes(name.toLowerCase()) && !frenchAll.toLowerCase().includes(name.toLowerCase()))
    add(null, `The name "${name}" must appear exactly as written, as in the English.`);
  if (FIRST_PERSON_FR.test(frenchAll) && !FIRST_PERSON_EN.test(englishAll))
    add(null, `No first-person visit claims ("nous avons séjourné", "testé", "visité"): the English makes none.`);
  const prose = fields.filter((f) => f.kind === "markdown" || f.kind === "paragraphs" || f.kind === "text");
  const proseEnglish = prose.map((f) => textOf(f.value)).join("\n");
  if (proseEnglish.length >= 200 && !looksFrench(prose.map((f) => textOf(out[f.key])).join("\n")))
    add(null, "The text is not in French.");
  return issues;
}

// ---------------------------------------------------------------------------
// Prompts.

const PLACES_FR =
  "Sidi Bou Saïd (not Sidi Bou Said), médina, Le Kef (au Kef), Médenine, Gabès, Kébili, Béja, Kélibia, Aïn Draham, " +
  "Chott el-Djérid; Tunis, Djerba, Hammamet, Sousse, Monastir, Mahdia, Tozeur, Douz, Carthage, La Marsa, Gammarth, " +
  "Houmt Souk, Midoun and Tabarka stay as they are";

export const SYSTEM_PROMPT = `You translate the English text of hightunis.com, a travel agency for Tunisia, into French for travellers from France, Belgium, Switzerland and Canada.

Rules:
- Write natural, warm French, as a French travel writer would, not word for word. Address the reader as "vous".
- Copy the names of hotels, dars, villas, restaurants and brands exactly as written in the English (for example "Dar El Jeld", "The Residence Tunis"). Never translate them.
- Write place names in their usual French form: ${PLACES_FR}.
- Copy every number exactly, as digits: prices, distances, times, ratings, counts, years. Never write a number in words, and never add a number the English does not have. A time may take the French form (15:00 becomes 15 h 00).
- Change no facts: add none, drop none, soften none. No first-person claims such as "nous avons séjourné" or "nous avons testé".
- Keep the structure of every field: the same paragraphs and line breaks, the same Markdown (## headings, "- " list items, | table | rows |, **bold**), and every link: translate the link text, never the address in brackets.
- A list gets a list of the same length, item for item, in the same order. In a description, a paragraph that starts with "## " is a heading and keeps the "## ".
- A field named meta_description or seo_description must be ${META_LENGTH.min} to ${META_LENGTH.max} characters long. A title or seo_title ending in " | HighTunis" keeps that ending.
- Facility names: short, as on a French hotel website ("Piscine extérieure", "Wi-Fi gratuit", "Parking privé").

Answer with the JSON object only, with exactly the keys you are given.`;

const WHAT: Record<Entity, string> = {
  hotel: "a stay's page (a hotel, dar or villa)",
  guide: "a region guide",
  estate: "one of our private estates",
  service: "an agency service",
};

export function promptFor(c: Candidate, fields: readonly Field[], problems: readonly string[] = []): string {
  const lines = [`Translate the English fields of ${WHAT[c.entity]} on hightunis.com into French.`];
  if ((c.entity === "hotel" || c.entity === "estate") && c.name) lines.push(`Its name, kept exactly as written: ${c.name}`);
  if ((c.entity === "hotel" || c.entity === "estate") && c.place) lines.push(`Where it is: ${c.place}`);
  lines.push("", "English fields, as JSON:", JSON.stringify(Object.fromEntries(fields.map((f) => [f.key, f.value])), null, 2));
  if (problems.length) lines.push("", "Your previous French had these problems. Fix all of them:", ...problems.map((p) => `- ${p}`));
  lines.push("", `Answer with a JSON object with exactly these keys: ${fields.map((f) => f.key).join(", ")}.`);
  return lines.join("\n");
}

/** The JSON schema of the answer: the same keys, each the same type as its English. */
export function schemaFor(fields: readonly Field[]): Record<string, unknown> {
  const faq = { type: "object", properties: { q: { type: "string" }, a: { type: "string" } }, required: ["q", "a"], additionalProperties: false };
  return {
    type: "object",
    properties: Object.fromEntries(
      fields.map((f) => [
        f.key,
        typeof f.value === "string" ? { type: "string" } : { type: "array", items: f.kind === "faqs" ? faq : { type: "string" } },
      ]),
    ),
    required: fields.map((f) => f.key),
    additionalProperties: false,
  };
}

/** Room for the answer: about one token per two characters of English, plus room to think. */
export function maxTokensFor(fields: readonly Field[]): number {
  const chars = fields.reduce((n, f) => n + JSON.stringify(f.value).length, 0);
  return Math.min(32000, Math.max(4000, Math.ceil(chars / 2) + 4000));
}

// ---------------------------------------------------------------------------
// One row: its fields, and the French columns its answer becomes.

/** A row's fields to send to Claude, given what is already known. */
export function fieldsFor(c: Candidate, known: { descriptionFr: string[] | null; newFacilities: string[] }): Field[] {
  const fields: Field[] = [];
  const text = (key: string, kind: FieldKind, value: string | null, max: number, droppable = false) => {
    if (value) fields.push({ key, kind, value, max, droppable });
  };
  switch (c.entity) {
    case "hotel": {
      const e = c.english;
      if (e.description.length && !known.descriptionFr) fields.push({ key: "description", kind: "paragraphs", value: e.description, max: 60 });
      if (known.newFacilities.length) fields.push({ key: "facilities", kind: "facilities", value: known.newFacilities, max: 300 });
      text("seo_title", "title", e.seo_title, 120, true);
      text("seo_description", "meta", e.seo_description, 320, true);
      if (e.guide) {
        text("guide_best_for", "text", e.guide.best_for, 400);
        text("guide_body", "markdown", e.guide.body, 20000);
        if (e.guide.good_to_know.length) fields.push({ key: "guide_good_to_know", kind: "list", value: e.guide.good_to_know, max: 30 });
        if (e.guide.faqs.length) fields.push({ key: "guide_faqs", kind: "faqs", value: e.guide.faqs, max: 30 });
      }
      break;
    }
    case "guide": {
      const e = c.english;
      // The page title keeps its " | HighTunis" ending (the page uses it as is).
      text("title", "title", e.title, 200);
      text("heading", "text", e.heading, 200);
      text("meta_description", "meta", e.meta_description, 320);
      text("body", "markdown", e.body, 60000);
      if (e.faqs.length) fields.push({ key: "faqs", kind: "faqs", value: e.faqs, max: 30 });
      break;
    }
    case "estate":
      text("description", "markdown", c.english.description, 20000);
      text("seo_title", "title", c.english.seo_title, 120, true);
      text("seo_description", "meta", c.english.seo_description, 320, true);
      break;
    case "service":
      text("title", "text", c.english.title, 200);
      text("description", "markdown", c.english.description, 5000);
      break;
  }
  return fields;
}

const answerText = (out: Row, key: string): string | null => (typeof out[key] === "string" ? (out[key] as string).trim() || null : null);
const answerList = (out: Row, key: string): string[] | null => (Array.isArray(out[key]) ? (out[key] as unknown[]).map(str) : null);
const answerFaqs = (out: Row, key: string): Faq[] | null => (Array.isArray(out[key]) ? faqList(out[key]) : null);

/** The French columns for a row (bookkeeping not included). Fields not asked are left empty. */
export function frenchColumns(
  c: Candidate,
  out: Row,
  known: { descriptionFr: string[] | null; facilitiesFr: string[] | null },
): Record<string, unknown> {
  switch (c.entity) {
    case "hotel": {
      const description = known.descriptionFr ?? (c.english.description.length ? answerList(out, "description") : null);
      return {
        description_fr: description,
        facilities_fr: c.english.facilities.length ? known.facilitiesFr : null,
        seo_title_fr: answerText(out, "seo_title"),
        seo_description_fr: answerText(out, "seo_description"),
        guide_best_for_fr: answerText(out, "guide_best_for"),
        guide_body_fr: answerText(out, "guide_body"),
        guide_good_to_know_fr: answerList(out, "guide_good_to_know"),
        guide_faqs_fr: answerFaqs(out, "guide_faqs"),
        fr_description_source: !description ? null : known.descriptionFr ? "nuitee" : "claude",
      };
    }
    case "guide":
      return {
        title_fr: answerText(out, "title"),
        heading_fr: answerText(out, "heading"),
        meta_description_fr: answerText(out, "meta_description"),
        body_fr: answerText(out, "body"),
        faqs_fr: answerFaqs(out, "faqs") ?? [],
      };
    case "estate":
      return {
        description_fr: answerText(out, "description"),
        seo_title_fr: answerText(out, "seo_title"),
        seo_description_fr: answerText(out, "seo_description"),
      };
    case "service":
      return { title_fr: answerText(out, "title"), description_fr: answerText(out, "description") };
  }
}

// ---------------------------------------------------------------------------
// A run.

export type TranslateRequest = { system: string; prompt: string; schema: Record<string, unknown>; maxTokens: number };
export type TranslateAnswer = { json: unknown; usage?: { input: number; output: number } };
/** Claude, or a fake in the tests. */
export type Translator = (req: TranslateRequest) => Promise<TranslateAnswer>;

export interface TranslationStore {
  /** Every row of these kinds that the site shows, in the order to translate them. */
  load(kinds: readonly Entity[]): Promise<Candidate[]>;
  /** Writes a row's French. "changed": a person marked it reviewed meanwhile, so nothing was written. */
  save(c: Candidate, columns: Record<string, unknown>): Promise<"saved" | "changed">;
  /** Reviewed rows whose English changed since: marked stale. */
  markStale(rows: readonly Candidate[]): Promise<void>;
}

export type RunOptions = {
  kinds?: readonly Entity[];
  /** Rows to leave out ("hotel:slug"): Admin sends the ones that failed earlier in the same press. */
  skip?: readonly string[];
  /** No new row is started after this long; the rest are left for the next call. */
  startWithinMs?: number;
  /** Rows translated at the same time. */
  concurrency?: number;
  /** At most this many rows. */
  limit?: number;
  /** Only count and list what would be translated. */
  dryRun?: boolean;
};

export type RunDeps = {
  store: TranslationStore;
  translate: Translator;
  /** Nuitee's own French description of a stay, or null. */
  nuiteeFrench?: (liteapiId: string) => Promise<string[] | null>;
  now?: () => number;
  log?: (line: string) => void;
};

export type DoneRow = {
  id: string;
  entity: Entity;
  slug: string | null;
  label: string;
  /** Stays: where the French description came from. */
  description?: "nuitee" | "claude" | null;
  /** SEO overrides left out after failing their checks twice (the French template is used). */
  dropped?: string[];
};

export type RunResult = {
  done: DoneRow[];
  failed: { id: string; label: string; reason: string }[];
  /** Marked reviewed by a person while being translated: left as they were. */
  changed: string[];
  /** Reviewed rows whose English changed: marked stale. */
  staled: string[];
  /** Rows still to translate after this run. */
  left: number;
  /** Rows to translate when the run started. */
  todo: number;
  /** Dry run: the rows that would be translated. */
  pending?: string[];
  tokens: { input: number; output: number };
};

/** Facility names already translated: from rows whose French was made from their current English. */
export function facilityDictionary(rows: readonly Candidate[]): Map<string, string> {
  const dict = new Map<string, string>();
  for (const c of rows) {
    if (c.entity !== "hotel" || !c.facilitiesFr || !c.fr_source_hash) continue;
    if (c.fr_status !== "machine" && c.fr_status !== "reviewed") continue;
    if (c.fr_source_hash !== sourceHash(c.english)) continue;
    if (c.facilitiesFr.length !== c.english.facilities.length) continue;
    c.english.facilities.forEach((en, i) => {
      const fr = c.facilitiesFr![i];
      if (fr && !dict.has(en)) dict.set(en, fr);
    });
  }
  return dict;
}

const short = (s: string, n = 300) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export async function runTranslation(deps: RunDeps, options: RunOptions = {}): Promise<RunResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const kinds = ENTITIES.filter((k) => !options.kinds || options.kinds.includes(k));
  const skip = new Set(options.skip ?? []);
  const rows = (await deps.store.load(kinds)).filter((c) => c.key);

  const todo: Candidate[] = [];
  const toStale: Candidate[] = [];
  for (const c of rows) {
    if (!hasEnglish(c)) continue;
    const decision = decide(c.fr_status, c.fr_source_hash, sourceHash(c.english));
    if (decision === "mark-stale") toStale.push(c);
    else if (decision === "translate" && !skip.has(rowId(c))) todo.push(c);
  }
  const ordered = kinds.flatMap((k) => todo.filter((c) => c.entity === k));
  const result: RunResult = { done: [], failed: [], changed: [], staled: [], left: ordered.length, todo: ordered.length, tokens: { input: 0, output: 0 } };

  if (options.dryRun) {
    result.pending = ordered.map((c) => `${rowId(c)} (${c.label})`);
    result.staled = toStale.map(rowId);
    return result;
  }
  if (toStale.length) {
    await deps.store.markStale(toStale);
    result.staled = toStale.map(rowId);
  }

  const facilities = facilityDictionary(rows);
  const limit = Math.min(ordered.length, options.limit ?? Infinity);
  const startWithin = options.startWithinMs ?? Infinity;
  let next = 0;

  const ask = async (c: Candidate, fields: readonly Field[], problems: string[]): Promise<unknown> => {
    const answer = await deps.translate({ system: SYSTEM_PROMPT, prompt: promptFor(c, fields, problems), schema: schemaFor(fields), maxTokens: maxTokensFor(fields) });
    result.tokens.input += answer.usage?.input ?? 0;
    result.tokens.output += answer.usage?.output ?? 0;
    return answer.json;
  };

  const translateRow = async (c: Candidate): Promise<void> => {
    const id = rowId(c);
    let descriptionFr: string[] | null = null;
    if (c.entity === "hotel" && c.english.description.length && c.liteapiId && deps.nuiteeFrench) {
      const fromNuitee = await deps.nuiteeFrench(c.liteapiId).catch(() => null);
      descriptionFr = acceptNuiteeFrench(fromNuitee, c.english.description);
    }
    const newFacilities = c.entity === "hotel" ? [...new Set(c.english.facilities.filter((f) => !facilities.has(f)))] : [];
    const fields = fieldsFor(c, { descriptionFr, newFacilities });

    let out: Row = {};
    const dropped: string[] = [];
    if (fields.length) {
      let problems: string[] = [];
      let issues: Issue[] = [];
      let ok = false;
      /** An answer whose only problems are SEO overrides: usable without them. */
      let usable: { answer: Row; bad: Set<string> } | null = null;
      for (let attempt = 0; attempt < 2 && !ok; attempt++) {
        let answer: unknown;
        try {
          answer = await ask(c, fields, problems);
        } catch (err) {
          issues = [{ key: "*", message: `Claude: ${err instanceof Error ? err.message : String(err)}`, droppable: false }];
          continue;
        }
        issues = checkAnswer(fields, answer, c.entity === "hotel" || c.entity === "estate" ? c.name : null);
        if (!issues.length) {
          out = answer as Row;
          ok = true;
        } else {
          problems = issues.map((i) => i.message);
          if (issues.every((i) => i.droppable)) usable = { answer: answer as Row, bad: new Set(issues.map((i) => i.key)) };
        }
      }
      if (!ok && usable) {
        // Only SEO overrides failed twice: they are left out (the French
        // template is used), and the rest is kept.
        const { answer, bad } = usable;
        dropped.push(...bad);
        out = Object.fromEntries(Object.entries(answer).filter(([k]) => !bad.has(k)));
        ok = true;
      }
      if (!ok) {
        const reason = short(issues.map((i) => i.message).join(" "));
        result.failed.push({ id, label: c.label, reason });
        deps.log?.(`[translate-fr] failed ${id}: ${reason}`);
        return;
      }
    }

    let facilitiesFr: string[] | null = null;
    if (c.entity === "hotel") {
      const answered = Array.isArray(out.facilities) ? (out.facilities as string[]) : [];
      newFacilities.forEach((en, i) => {
        const fr = str(answered[i]);
        if (fr) facilities.set(en, fr);
      });
      facilitiesFr = c.english.facilities.map((f) => facilities.get(f) ?? "");
      if (facilitiesFr.some((f) => !f)) {
        result.failed.push({ id, label: c.label, reason: "Some facility names have no French." });
        return;
      }
    }

    const columns = {
      ...frenchColumns(c, out, { descriptionFr, facilitiesFr }),
      fr_status: "machine",
      fr_source_hash: sourceHash(c.english),
      fr_translated_at: new Date(now()).toISOString(),
    };
    try {
      if ((await deps.store.save(c, columns)) === "changed") {
        result.changed.push(id);
        return;
      }
    } catch (err) {
      const reason = short(`Saving: ${err instanceof Error ? err.message : String(err)}`);
      result.failed.push({ id, label: c.label, reason });
      deps.log?.(`[translate-fr] failed ${id}: ${reason}`);
      return;
    }
    const row: DoneRow = { id, entity: c.entity, slug: c.slug, label: c.label };
    if (c.entity === "hotel") row.description = (columns as { fr_description_source?: "nuitee" | "claude" | null }).fr_description_source ?? null;
    if (dropped.length) row.dropped = dropped;
    result.done.push(row);
  };

  const worker = async () => {
    while (next < limit && now() - started < startWithin) {
      const c = ordered[next++]!;
      await translateRow(c);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, options.concurrency ?? 3) }, worker));
  result.left = ordered.length - next;
  return result;
}

// ---------------------------------------------------------------------------
// After a run.

/** Sonnet 5.5's price per million tokens, input and output, in US dollars. */
const PRICE_PER_MTOK = { input: 2, output: 10 } as const;

/** What a run's tokens cost, roughly. */
export function costUsd(tokens: { input: number; output: number }): number {
  return (tokens.input * PRICE_PER_MTOK.input + tokens.output * PRICE_PER_MTOK.output) / 1_000_000;
}

/** The log line: "[translate-fr] done 12, left 140, failed 1 (descriptions from Nuitee 7) · 85k in, 40k out, about $0.57". */
export function summaryLine(r: RunResult): string {
  const nuitee = r.done.filter((d) => d.description === "nuitee").length;
  const k = (n: number) => `${Math.round(n / 1000)}k`;
  const parts = [`[translate-fr] done ${r.done.length}, left ${r.left}, failed ${r.failed.length}`];
  if (nuitee) parts[0] += ` (descriptions from Nuitee ${nuitee})`;
  if (r.staled.length) parts.push(`marked stale ${r.staled.length}`);
  if (r.tokens.input || r.tokens.output) parts.push(`${k(r.tokens.input)} in, ${k(r.tokens.output)} out, about $${costUsd(r.tokens).toFixed(2)}`);
  return parts.join(" · ");
}

/**
 * The public pages a run changed: each French page, the French lists, and
 * for a guide its English page too (it now names its French version).
 */
export function frenchPageUrls(done: readonly DoneRow[], site: string): string[] {
  const urls = new Set<string>();
  for (const d of done) {
    if ((d.entity === "hotel" || d.entity === "estate") && d.slug) {
      urls.add(`${site}/fr/listings/${encodeURIComponent(d.slug)}`);
      urls.add(`${site}/fr/listings`);
    } else if (d.entity === "guide" && d.slug) {
      urls.add(`${site}/fr/guides/${encodeURIComponent(guideSlugFr(d.slug))}`);
      urls.add(`${site}/guides/${encodeURIComponent(d.slug)}`);
      urls.add(`${site}/fr/guides`);
    } else if (d.entity === "service") urls.add(`${site}/fr/services`);
  }
  return [...urls];
}
