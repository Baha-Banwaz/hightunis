// The French editor in Admin: which fields a stay, guide, estate or service
// has in French, each beside its English, and the rules for saving them.
//
// A French text saved here is "reviewed": the translation job never
// overwrites it. It stores the fingerprint of the English it was checked
// against, so when the English changes later the job marks it "stale" for a
// person to look at again, as it does for any reviewed row (translate.ts).
//
// Pure: the route (app/api/admin/french) reads and writes the database.

import { stayDescriptionFr, stayTitleFr, estateTitleFr } from "../hotels/seo-fr.ts";
import { estateDescription, type SeoStay } from "../hotels/seo.ts";
import { guideSlugFr } from "./locales.ts";
import {
  estateCandidate,
  guideCandidate,
  hotelCandidate,
  serviceCandidate,
  sourceHash,
  type Candidate,
  type Entity,
} from "./translate.ts";

export type Faq = { q: string; a: string };
export type FieldKind = "line" | "text" | "markdown" | "paragraphs" | "list" | "faqs";
export type FieldValue = string | string[] | Faq[] | null;
export type FrStatus = "machine" | "reviewed" | "stale";

export type EditorField = {
  /** The _fr column. */
  key: string;
  label: string;
  kind: FieldKind;
  /** Characters for one text (line, text, markdown), or for one item of a list. */
  max: number;
  /** Lists and FAQs: how many items at most. */
  maxItems?: number;
  english: FieldValue;
  value: FieldValue;
  /** What an empty field means on the page: the generated French text. */
  placeholder?: string;
  hint?: string;
  section?: string;
  /** A list the page uses only when it has as many items as the English (the facilities). */
  sameLength?: boolean;
};

export type EditorDoc = {
  entity: Entity;
  /** What the editor sends back: the id of a stay, estate or service, the slug of a guide. */
  key: string;
  label: string;
  /** The French page, for "Open the page". */
  pagePath: string | null;
  status: FrStatus | null;
  translatedAt: string | null;
  /** Stays: where the French description came from. */
  descriptionSource: "nuitee" | "claude" | null;
  /** The English changed after this French was written or reviewed. */
  englishChanged: boolean;
  /** An intro line above the fields. */
  note: string;
  fields: EditorField[];
};

type Row = Record<string, unknown>;

/** Where each kind of row lives, and how the editor names it. */
export const EDITOR_TABLES: Record<Entity, { table: string; key: "id" | "slug" }> = {
  hotel: { table: "hotels", key: "id" },
  guide: { table: "guides", key: "slug" },
  estate: { table: "properties", key: "id" },
  service: { table: "services", key: "id" },
};

const BOOKKEEPING = "fr_status, fr_source_hash, fr_translated_at";

/** Everything the editor shows and the fingerprint needs, per kind of row. */
export const EDITOR_COLUMNS: Record<Entity, string> = {
  hotel:
    "id, liteapi_id, slug, name, kind, hotel_type_id, city, governorate, stars, address, photos, in_feed, hidden, " +
    "description, facilities, seo_title, seo_description, guide_best_for, guide_body, guide_good_to_know, guide_faqs, " +
    "description_fr, facilities_fr, seo_title_fr, seo_description_fr, guide_best_for_fr, guide_body_fr, guide_good_to_know_fr, guide_faqs_fr, " +
    `${BOOKKEEPING}, fr_description_source`,
  guide: `slug, title, heading, meta_description, body, faqs, title_fr, heading_fr, meta_description_fr, body_fr, faqs_fr, ${BOOKKEEPING}`,
  estate: `id, slug, name, location, category, description, published, seo_title, seo_description, description_fr, seo_title_fr, seo_description_fr, ${BOOKKEEPING}`,
  service: `id, title, description, published, title_fr, description_fr, ${BOOKKEEPING}`,
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const strList = (v: unknown): string[] | null =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : null;
const faqs = (v: unknown): Faq[] | null =>
  Array.isArray(v)
    ? v
        .filter((f): f is Faq => !!f && typeof f === "object" && typeof (f as Faq).q === "string" && typeof (f as Faq).a === "string")
        .map((f) => ({ q: f.q, a: f.a }))
    : null;

const CANDIDATE: Record<Entity, (row: Row) => Candidate> = {
  hotel: hotelCandidate,
  guide: guideCandidate,
  estate: estateCandidate,
  service: serviceCandidate,
};

/** The fingerprint of a row's English, exactly as the translation job takes it. */
export function englishHash(entity: Entity, row: Row): string {
  return sourceHash(CANDIDATE[entity](row).english);
}

const status = (v: unknown): FrStatus | null => (v === "machine" || v === "reviewed" || v === "stale" ? v : null);

const MARKDOWN_HINT =
  'Keep the English layout: "## " starts a section, "- " a list item, **bold**, [text](https://...) a link, a blank line between blocks.';

function hotelFields(row: Row): EditorField[] {
  const seo = { ...(row as unknown as SeoStay), seo_title: null, seo_description: null };
  const englishFacilities = strList(row.facilities) ?? [];
  const fields: EditorField[] = [
    {
      key: "description_fr",
      label: "Description",
      kind: "paragraphs",
      max: 5000,
      maxItems: 60,
      english: strList(row.description),
      value: strList(row.description_fr),
      hint: "A blank line between paragraphs. Empty: the page shows the English description.",
      section: "About the stay",
    },
    {
      key: "facilities_fr",
      label: "Facilities",
      kind: "list",
      max: 120,
      maxItems: 300,
      english: englishFacilities,
      value: strList(row.facilities_fr),
      sameLength: true,
      hint: `One per line, in the same order as the English (${englishFacilities.length}). A list of another length is not used: the page shows the English facilities.`,
      section: "About the stay",
    },
    {
      key: "seo_title_fr",
      label: "Page title",
      kind: "line",
      max: 120,
      english: str(row.seo_title),
      value: str(row.seo_title_fr),
      placeholder: stayTitleFr(seo),
      hint: 'Empty: the generated French title, shown in grey. "| HighTunis" is added to a title that lacks it.',
      section: "Search engines",
    },
    {
      key: "seo_description_fr",
      label: "Meta description",
      kind: "text",
      max: 320,
      english: str(row.seo_description),
      value: str(row.seo_description_fr),
      placeholder: stayDescriptionFr(seo),
      hint: "Empty: the generated French description, shown in grey. Aim for 140 to 160 characters.",
      section: "Search engines",
    },
  ];
  // The guide only where there is one, in either language.
  if (str(row.guide_body) || str(row.guide_body_fr)) {
    fields.push(
      {
        key: "guide_best_for_fr",
        label: "Best for",
        kind: "line",
        max: 400,
        english: str(row.guide_best_for),
        value: str(row.guide_best_for_fr),
        section: "The HighTunis guide",
      },
      {
        key: "guide_body_fr",
        label: "Text",
        kind: "markdown",
        max: 20000,
        english: str(row.guide_body),
        value: str(row.guide_body_fr),
        hint: `${MARKDOWN_HINT} Empty: the page shows the whole guide in English.`,
        section: "The HighTunis guide",
      },
      {
        key: "guide_good_to_know_fr",
        label: "Good to know, one per line",
        kind: "list",
        max: 600,
        maxItems: 30,
        english: strList(row.guide_good_to_know),
        value: strList(row.guide_good_to_know_fr),
        section: "The HighTunis guide",
      },
      {
        key: "guide_faqs_fr",
        label: "FAQs",
        kind: "faqs",
        max: 3000,
        maxItems: 30,
        english: faqs(row.guide_faqs),
        value: faqs(row.guide_faqs_fr),
        section: "The HighTunis guide",
      },
    );
  }
  return fields;
}

function guideFields(row: Row): EditorField[] {
  return [
    {
      key: "title_fr",
      label: "Page title",
      kind: "line",
      max: 200,
      english: str(row.title),
      value: str(row.title_fr),
      hint: 'Keep "| HighTunis" at the end, as in the English.',
    },
    {
      key: "meta_description_fr",
      label: "Meta description",
      kind: "text",
      max: 320,
      english: str(row.meta_description),
      value: str(row.meta_description_fr),
      hint: "Aim for 140 to 160 characters.",
    },
    { key: "heading_fr", label: "Heading", kind: "line", max: 200, english: str(row.heading), value: str(row.heading_fr) },
    {
      key: "body_fr",
      label: "The guide",
      kind: "markdown",
      max: 60000,
      english: str(row.body),
      value: str(row.body_fr),
      hint: `${MARKDOWN_HINT} "| a | b |" lines make a table; keep links to the stays as they are (the French page points them to the French stay pages). Empty: the French page shows the English guide, hidden from search engines.`,
    },
    { key: "faqs_fr", label: "FAQs", kind: "faqs", max: 3000, maxItems: 30, english: faqs(row.faqs), value: faqs(row.faqs_fr) },
  ];
}

function estateFields(row: Row): EditorField[] {
  const estate = {
    name: str(row.name) ?? "",
    location: str(row.location),
    category: str(row.category),
    description: str(row.description_fr) ?? str(row.description),
    seo_title: null,
    seo_description: null,
  };
  return [
    {
      key: "description_fr",
      label: "Description",
      kind: "markdown",
      max: 20000,
      english: str(row.description),
      value: str(row.description_fr),
      hint: "Empty: the page shows the English description.",
    },
    {
      key: "seo_title_fr",
      label: "Page title",
      kind: "line",
      max: 120,
      english: str(row.seo_title),
      value: str(row.seo_title_fr),
      placeholder: estateTitleFr(estate),
      hint: 'Empty: the generated French title, shown in grey. "| HighTunis" is added to a title that lacks it.',
      section: "Search engines",
    },
    {
      key: "seo_description_fr",
      label: "Meta description",
      kind: "text",
      max: 320,
      english: str(row.seo_description),
      value: str(row.seo_description_fr),
      placeholder: estateDescription(estate),
      hint: "Empty: taken from the French description, shown in grey. Aim for 140 to 160 characters.",
      section: "Search engines",
    },
  ];
}

function serviceFields(row: Row): EditorField[] {
  return [
    { key: "title_fr", label: "Title", kind: "line", max: 200, english: str(row.title), value: str(row.title_fr) },
    {
      key: "description_fr",
      label: "Description",
      kind: "text",
      max: 5000,
      english: str(row.description),
      value: str(row.description_fr),
    },
  ];
}

const NOTES: Record<Entity, string> = {
  hotel: "The French page (/fr/listings) shows each French field that is filled, and the English for the rest.",
  guide: "The French guide is shown once its text is filled; until then /fr/guides shows the English guide.",
  estate: "The French page shows the French description once it is filled, and the English until then.",
  service: "Shown on /fr/services. An empty field shows the English.",
};

/** The editor for one row, as read with EDITOR_COLUMNS. */
export function editorDoc(entity: Entity, row: Row): EditorDoc {
  const slug = str(row.slug);
  const stored = str(row.fr_source_hash);
  const fields =
    entity === "hotel" ? hotelFields(row) : entity === "guide" ? guideFields(row) : entity === "estate" ? estateFields(row) : serviceFields(row);
  return {
    entity,
    key: String(row[EDITOR_TABLES[entity].key] ?? ""),
    label: str(row.name) ?? str(row.heading) ?? str(row.title) ?? slug ?? "",
    pagePath:
      entity === "service"
        ? "/fr/services"
        : !slug
          ? null
          : entity === "guide"
            ? `/fr/guides/${guideSlugFr(slug)}`
            : `/fr/listings/${slug}`,
    status: status(row.fr_status),
    translatedAt: str(row.fr_translated_at),
    descriptionSource: row.fr_description_source === "nuitee" || row.fr_description_source === "claude" ? row.fr_description_source : null,
    englishChanged: !!stored && stored !== englishHash(entity, row),
    note: NOTES[entity],
    fields,
  };
}

/** Whether the row's French page is public (and worth telling IndexNow about). */
export function isPublic(entity: Entity, row: Row): boolean {
  if (entity === "hotel") return row.in_feed === true && row.hidden !== true;
  if (entity === "estate" || entity === "service") return row.published === true;
  return true;
}

/**
 * Why this French can't be saved over this row, or null. The facilities are
 * translated name by name, in the English order: a list of another length
 * would never be shown, so it is refused here rather than saved unseen.
 */
export function frenchSaveProblem(entity: Entity, row: Row, french: Record<string, unknown>): string | null {
  if (entity === "hotel" && Array.isArray(french.facilities_fr)) {
    const english = strList(row.facilities)?.length ?? 0;
    const given = french.facilities_fr.length;
    if (given !== english) {
      return `The French facilities need one line per English facility: ${english}, not ${given}. Leave the field empty to show the English ones.`;
    }
  }
  return null;
}
