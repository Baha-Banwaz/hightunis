// Writes supabase-phase15-french-data.sql (and its ROLLBACK) from the
// translated units in dictionary.json.
//
// Every row is put together from its units, then checked with the job's own
// checkAnswer() (numbers, names, lengths, structure, links, French), and
// written the way the job would save it: frenchColumns(), fr_status
// 'machine', and the fingerprint of the English it was translated from.
//
// The SQL works the same fingerprint out of the row in the database and
// writes the French only when the two match, so a row whose English changed
// since the copy is left for the nightly job.
//
//   node scripts/french-first-run/build-sql.ts [copy|<export file>]
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkAnswer, fieldsFor, frenchColumns, hasEnglish, sourceHash, type Candidate, type Faq } from "../../lib/i18n/translate.ts";
import { joinBody, keyOf, readDictionary, splitBody, type Kind } from "./work.ts";
import { loadCandidates } from "./source.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = join(ROOT, "supabase-phase15-french-data.sql");
const OUT_ROLLBACK = join(ROOT, "supabase-phase15-french-data-ROLLBACK.sql");

/** fr_translated_at of every row this file writes: the ROLLBACK finds them by it. */
export const RUN_AT = "2026-12-19T12:00:00Z";

type Table = "guides" | "hotels" | "services";
const TABLE: Record<Candidate["entity"], Table | null> = { guide: "guides", hotel: "hotels", service: "services", estate: null };

/** The type of every column written, for the SQL literals. */
const TYPES: Record<string, "text" | "text[]" | "jsonb" | "timestamptz"> = {
  description_fr: "text",
  facilities_fr: "text[]",
  seo_title_fr: "text",
  seo_description_fr: "text",
  guide_best_for_fr: "text",
  guide_body_fr: "text",
  guide_good_to_know_fr: "text[]",
  guide_faqs_fr: "jsonb",
  fr_description_source: "text",
  title_fr: "text",
  heading_fr: "text",
  meta_description_fr: "text",
  body_fr: "text",
  faqs_fr: "jsonb",
  fr_status: "text",
  fr_source_hash: "text",
  fr_translated_at: "timestamptz",
};
const typeOf = (table: Table, column: string) => (table === "hotels" && column === "description_fr" ? "text[]" : TYPES[column]);

// ---------------------------------------------------------------------------
// A row's answer, from the dictionary.

type Built = { c: Candidate; table: Table; hash: string; columns: Record<string, unknown> };

function build(c: Candidate, dict: Record<string, string>): { built: Built | null; problems: string[] } {
  const problems: string[] = [];
  const tr = (kind: Kind, en: string): string => {
    const fr = dict[keyOf(kind, en)];
    if (fr === undefined) problems.push(`no French for ${kind}: ${en.slice(0, 80)}`);
    return fr ?? "";
  };
  const body = (md: string) => {
    const { blocks, seps } = splitBody(md);
    return joinBody(
      blocks.map((b) => tr("b", b)),
      seps,
    );
  };
  const faqs = (list: Faq[]) => list.map((f) => ({ q: tr("t", f.q), a: tr("t", f.a) }));
  const table = TABLE[c.entity];
  if (!table) return { built: null, problems: [`${c.entity} rows are not written by this file`] };

  const distinct = c.entity === "hotel" ? [...new Set(c.english.facilities)] : [];
  const fields = fieldsFor(c, { descriptionFr: null, newFacilities: distinct });
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    switch (c.entity) {
      case "hotel": {
        const e = c.english;
        if (f.key === "description") out[f.key] = e.description.map((p) => tr("p", p));
        else if (f.key === "facilities") out[f.key] = distinct.map((x) => tr("f", x));
        else if (f.key === "seo_title") out[f.key] = tr("h", e.seo_title!);
        else if (f.key === "seo_description") out[f.key] = tr("m", e.seo_description!);
        else if (f.key === "guide_best_for") out[f.key] = tr("t", e.guide!.best_for);
        else if (f.key === "guide_body") out[f.key] = body(e.guide!.body);
        else if (f.key === "guide_good_to_know") out[f.key] = e.guide!.good_to_know.map((x) => tr("t", x));
        else if (f.key === "guide_faqs") out[f.key] = faqs(e.guide!.faqs);
        break;
      }
      case "guide": {
        const e = c.english;
        if (f.key === "title") out[f.key] = tr("h", e.title);
        else if (f.key === "heading") out[f.key] = tr("t", e.heading);
        else if (f.key === "meta_description") out[f.key] = tr("m", e.meta_description);
        else if (f.key === "body") out[f.key] = body(e.body);
        else if (f.key === "faqs") out[f.key] = faqs(e.faqs);
        break;
      }
      case "service":
        if (f.key === "title") out[f.key] = tr("t", c.english.title);
        else if (f.key === "description") out[f.key] = body(c.english.description!);
        break;
    }
    if (!(f.key in out)) problems.push(`field ${f.key} not handled`);
  }
  if (problems.length) return { built: null, problems };

  const issues = checkAnswer(fields, out, c.entity === "hotel" ? c.name : null);
  if (issues.length) return { built: null, problems: issues.map((i) => `${i.key}: ${i.message}`) };

  const facilitiesFr = c.entity === "hotel" ? c.english.facilities.map((x) => tr("f", x)) : null;
  const hash = sourceHash(c.english);
  const columns = {
    ...frenchColumns(c, out, { descriptionFr: null, facilitiesFr }),
    fr_status: "machine",
    fr_source_hash: hash,
    fr_translated_at: RUN_AT,
  };
  return { built: { c, table, hash, columns }, problems: [] };
}

// ---------------------------------------------------------------------------
// SQL.

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

function literal(value: unknown, type: string): string {
  if (value === null || value === undefined) return "NULL";
  switch (type) {
    case "text":
      return q(value as string);
    case "text[]":
      return `ARRAY[\n    ${(value as string[]).map(q).join(",\n    ")}\n  ]::text[]`;
    case "jsonb":
      return `${q(JSON.stringify(value))}::jsonb`;
    case "timestamptz":
      return `${q(value as string)}::timestamptz`;
  }
  throw new Error(`no SQL type for ${type}`);
}

/** The row in the database, by the key the copy has: slug for stays and guides; id, else title, for services. */
function whereKey(b: Built): string {
  if (b.c.entity === "service") return b.c.key ? `t.id = ${q(b.c.key)}::uuid` : `pg_temp.fr_s(t.title) = ${q(b.c.english.title)}`;
  return `t.slug = ${q(b.c.key)}`;
}
const keyColumn = (b: Built) => (b.c.entity === "service" ? (b.c.key ? "id" : "title") : "slug");
const keyValue = (b: Built) => (b.c.entity === "service" && !b.c.key ? b.c.english.title : b.c.key);

const FINGERPRINT_FUNCTIONS = String.raw`-- The fingerprint of a row's English, worked out exactly as the nightly job
-- does it (sourceHash() in lib/i18n/translate.ts): every text trimmed, empty
-- list items and incomplete FAQs left out, then the first 32 hex characters
-- of the SHA-256 of a JSON text with its keys in alphabetical order.
-- Temporary functions: they disappear when this session ends.

-- A text as the job reads it: CR LF and CR become LF, then trimmed of the
-- characters JavaScript's trim() removes. NULL becomes ''.
CREATE OR REPLACE FUNCTION pg_temp.fr_s(x text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(regexp_replace(
    replace(replace(x, E'\r\n', E'\n'), E'\r', E'\n'),
    '^[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+|[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+$',
    '', 'g'), '')
$$;

-- A JSON value: a string, or null.
CREATE OR REPLACE FUNCTION pg_temp.fr_j(x text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN x IS NULL THEN 'null' ELSE to_json(x)::text END
$$;

-- A list of texts, empty items left out: ["a","b"].
CREATE OR REPLACE FUNCTION pg_temp.fr_list(a text[]) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT '[' || coalesce(string_agg(pg_temp.fr_j(pg_temp.fr_s(e)), ',' ORDER BY o) FILTER (WHERE pg_temp.fr_s(e) <> ''), '') || ']'
  FROM unnest(coalesce(a, '{}'::text[])) WITH ORDINALITY AS u(e, o)
$$;

-- FAQs with both a question and an answer: [{"a":"...","q":"..."}].
CREATE OR REPLACE FUNCTION pg_temp.fr_faqs(v jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT '[' || coalesce(string_agg('{"a":' || pg_temp.fr_j(a) || ',"q":' || pg_temp.fr_j(q) || '}', ',' ORDER BY o), '') || ']'
  FROM (
    SELECT o,
      pg_temp.fr_s(CASE WHEN jsonb_typeof(e) = 'object' AND jsonb_typeof(e -> 'q') = 'string' THEN e ->> 'q' END) AS q,
      pg_temp.fr_s(CASE WHEN jsonb_typeof(e) = 'object' AND jsonb_typeof(e -> 'a') = 'string' THEN e ->> 'a' END) AS a
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v) = 'array' THEN v ELSE '[]'::jsonb END) WITH ORDINALITY AS x(e, o)
  ) f
  WHERE q <> '' AND a <> ''
$$;

CREATE OR REPLACE FUNCTION pg_temp.fr_hash(stable text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT left(encode(sha256(convert_to(stable, 'UTF8')), 'hex'), 32)
$$;

-- A stay: description, facilities, guide (null without a guide text), seo_description, seo_title.
CREATE OR REPLACE FUNCTION pg_temp.fr_fp_hotel(h public.hotels) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT pg_temp.fr_hash(
    '{"description":' || pg_temp.fr_list(h.description)
    || ',"facilities":' || pg_temp.fr_list(h.facilities)
    || ',"guide":' || CASE WHEN pg_temp.fr_s(h.guide_body) = '' THEN 'null' ELSE
         '{"best_for":' || pg_temp.fr_j(pg_temp.fr_s(h.guide_best_for))
         || ',"body":' || pg_temp.fr_j(pg_temp.fr_s(h.guide_body))
         || ',"faqs":' || pg_temp.fr_faqs(h.guide_faqs)
         || ',"good_to_know":' || pg_temp.fr_list(h.guide_good_to_know) || '}' END
    || ',"seo_description":' || pg_temp.fr_j(nullif(pg_temp.fr_s(h.seo_description), ''))
    || ',"seo_title":' || pg_temp.fr_j(nullif(pg_temp.fr_s(h.seo_title), '')) || '}')
$$;

-- A region guide: body, faqs, heading, meta_description, title.
CREATE OR REPLACE FUNCTION pg_temp.fr_fp_guide(g public.guides) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT pg_temp.fr_hash(
    '{"body":' || pg_temp.fr_j(pg_temp.fr_s(g.body))
    || ',"faqs":' || pg_temp.fr_faqs(g.faqs)
    || ',"heading":' || pg_temp.fr_j(pg_temp.fr_s(g.heading))
    || ',"meta_description":' || pg_temp.fr_j(pg_temp.fr_s(g.meta_description))
    || ',"title":' || pg_temp.fr_j(pg_temp.fr_s(g.title)) || '}')
$$;

-- An agency service: description (null when empty), title.
CREATE OR REPLACE FUNCTION pg_temp.fr_fp_service(s public.services) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT pg_temp.fr_hash(
    '{"description":' || pg_temp.fr_j(nullif(pg_temp.fr_s(s.description), ''))
    || ',"title":' || pg_temp.fr_j(pg_temp.fr_s(s.title)) || '}')
$$;`;

const FP: Record<Table, string> = { hotels: "pg_temp.fr_fp_hotel(t)", guides: "pg_temp.fr_fp_guide(t)", services: "pg_temp.fr_fp_service(t)" };
const LABEL: Record<Table, string> = { guides: "region guides", hotels: "stays", services: "agency services" };

function updateOf(b: Built): string {
  const sets = Object.entries(b.columns).map(([col, v]) => `  ${col} = ${literal(v, typeOf(b.table, col))}`);
  return [
    `-- ${oneLine(b.c.label)}`,
    `UPDATE public.${b.table} AS t SET`,
    sets.join(",\n"),
    `WHERE ${whereKey(b)}`,
    `  AND (t.fr_status IS NULL OR t.fr_status = 'machine')`,
    `  AND ${FP[b.table]} = ${q(b.hash)};`,
  ].join("\n");
}

function report(rows: Built[]): string {
  const values = rows.map((b) => `    (${q(b.table)}, ${q(keyColumn(b))}, ${q(keyValue(b))}, ${q(b.hash)})`).join(",\n");
  return `-- What was written. One line per table: how many rows were expected, how
-- many hold this file's French, and the others with the reason.
WITH expected(tbl, key_column, key_value, hash) AS (
  VALUES
${values}
),
rows_now AS (
  SELECT 'hotels' AS tbl, 'slug' AS key_column, slug AS key_value, fr_status, fr_source_hash, fr_translated_at, pg_temp.fr_fp_hotel(h) AS hash_now FROM public.hotels h
  UNION ALL
  SELECT 'guides', 'slug', slug, fr_status, fr_source_hash, fr_translated_at, pg_temp.fr_fp_guide(g) FROM public.guides g
  UNION ALL
  SELECT 'services', 'id', id::text, fr_status, fr_source_hash, fr_translated_at, pg_temp.fr_fp_service(s) FROM public.services s
  UNION ALL
  SELECT 'services', 'title', pg_temp.fr_s(title), fr_status, fr_source_hash, fr_translated_at, pg_temp.fr_fp_service(s) FROM public.services s
),
checked AS (
  SELECT e.tbl, e.key_value,
    CASE
      WHEN r.tbl IS NULL THEN 'not found'
      WHEN r.fr_status = 'machine' AND r.fr_source_hash = e.hash AND r.fr_translated_at = '${RUN_AT}'::timestamptz THEN 'written'
      WHEN r.fr_status IN ('reviewed', 'stale') THEN 'kept: French marked ' || r.fr_status || ' in Admin'
      WHEN r.hash_now <> e.hash THEN 'English changed since the copy: left for the nightly job'
      ELSE 'not written'
    END AS result
  FROM expected e
  LEFT JOIN rows_now r ON r.tbl = e.tbl AND r.key_column = e.key_column AND r.key_value = e.key_value
)
SELECT tbl AS "table",
  count(*) AS expected,
  count(*) FILTER (WHERE result = 'written') AS written,
  coalesce(string_agg(key_value || ' (' || result || ')', '; ' ORDER BY key_value) FILTER (WHERE result <> 'written'), '') AS not_written
FROM checked
GROUP BY tbl
ORDER BY tbl;`;
}

function rollback(counts: Record<Table, number>): string {
  const cleared: Record<Table, string[]> = {
    hotels: [
      "description_fr",
      "facilities_fr",
      "seo_title_fr",
      "seo_description_fr",
      "guide_best_for_fr",
      "guide_body_fr",
      "guide_good_to_know_fr",
      "guide_faqs_fr",
      "fr_description_source",
    ],
    guides: ["title_fr", "heading_fr", "meta_description_fr", "body_fr", "faqs_fr"],
    services: ["title_fr", "description_fr"],
  };
  const tables: Table[] = ["guides", "hotels", "services"];
  return `-- ============================================================
-- ROLLBACK OF supabase-phase15-french-data.sql  --  SQL Editor
--
-- Empties the French text that file wrote: the rows it marked with
-- fr_translated_at = ${RUN_AT} that are still French written by the
-- machine. French edited and saved in Admin since, or translated again by the
-- nightly job, has another status or time and is kept.
--
-- The French pages then show the English text again for those rows (within
-- an hour), and the nightly job or "Translate to French" in Admin translates
-- them again. If some of these rows had machine French before the file ran,
-- that is emptied too, not brought back; the job translates them again.
--
-- The French columns themselves stay (supabase-phase15-french-ROLLBACK.sql
-- removes those). Safe to re-run.
-- ============================================================

BEGIN;

${tables
  .map(
    (t) => `-- ${LABEL[t]} (${counts[t]} written by the file)
UPDATE public.${t} SET
${[...cleared[t], "fr_status", "fr_source_hash", "fr_translated_at"].map((c) => `  ${c} = NULL`).join(",\n")}
WHERE fr_status = 'machine' AND fr_translated_at = '${RUN_AT}'::timestamptz;`,
  )
  .join("\n\n")}

COMMIT;

-- Check (read-only): expect 0 on every line.
SELECT 'guides' AS "table", count(*) AS still_from_the_file FROM public.guides WHERE fr_translated_at = '${RUN_AT}'::timestamptz
UNION ALL
SELECT 'hotels', count(*) FROM public.hotels WHERE fr_translated_at = '${RUN_AT}'::timestamptz
UNION ALL
SELECT 'services', count(*) FROM public.services WHERE fr_translated_at = '${RUN_AT}'::timestamptz;
`;
}

// ---------------------------------------------------------------------------

export async function buildAll(source: string): Promise<{ rows: Built[]; failed: { label: string; problems: string[] }[] }> {
  const dict = readDictionary();
  const rows: Built[] = [];
  const failed: { label: string; problems: string[] }[] = [];
  for (const c of await loadCandidates(source)) {
    if (!hasEnglish(c) || !TABLE[c.entity]) continue;
    const { built, problems } = build(c, dict);
    if (built) rows.push(built);
    else failed.push({ label: `${c.entity}:${c.label}`, problems });
  }
  return { rows, failed };
}

async function main() {
  const source = process.argv[2] ?? "copy";
  const { rows, failed } = await buildAll(source);
  if (failed.length) {
    for (const f of failed) console.error(`${f.label}\n  ${f.problems.join("\n  ")}`);
    console.error(`${failed.length} rows failed; nothing written.`);
    process.exit(1);
  }
  const order: Table[] = ["guides", "hotels", "services"];
  const counts = Object.fromEntries(order.map((t) => [t, rows.filter((b) => b.table === t).length])) as Record<Table, number>;
  const sections = order.map(
    (t) => `-- ---------- ${LABEL[t]}: ${counts[t]} ----------\n\n${rows
      .filter((b) => b.table === t)
      .map(updateOf)
      .join("\n\n")}`,
  );
  const sql = `-- ============================================================
-- PHASE 15, THE FRENCH TEXT (first run)  --  SQL Editor
--
-- Writes the French text of ${counts.hotels} stays, the ${counts.guides} region guides and the
-- ${counts.services} agency services. Run it after supabase-phase15-french.sql.
--
-- Translated in a Claude Code session rather than by the Admin button, with
-- the same rules and checks as lib/i18n/translate.ts ("vous", hotel names and
-- numbers exactly as in the English, no invented facts, meta descriptions of
-- 140 to 160 characters).
--
-- A row is written only when both are true:
--   1. It has no French yet, or French written by the machine
--      (fr_status NULL or 'machine'). French a person saved as reviewed in
--      Admin is never touched.
--   2. Its English is still the English this French was made from. The
--      file works out the same fingerprint of the English as the nightly job
--      and compares it with the one written here. A row whose English changed
--      is left alone, and the nightly job translates it.
--
-- Rows written get fr_status = 'machine' and that fingerprint in
-- fr_source_hash, so the nightly job and "Translate to French" in Admin see
-- them as up to date. They go on translating only rows that are new or whose
-- English changes later.
--
-- The French pages show the new text within an hour (their cache), or at once
-- after a save in Admin.
--
-- All or nothing (one transaction). Safe to re-run. The last query shows,
-- per table, how many rows were written and which were not, and why.
-- Undo with supabase-phase15-french-data-ROLLBACK.sql.
-- ============================================================

BEGIN;

${FINGERPRINT_FUNCTIONS}

${sections.join("\n\n")}

COMMIT;

${report(rows)}
`;
  writeFileSync(OUT, sql);
  writeFileSync(OUT_ROLLBACK, rollback(counts));
  console.log(`${rows.length} rows (${order.map((t) => `${t} ${counts[t]}`).join(", ")}), ${Math.round(Buffer.byteLength(sql) / 1024)} KB`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
