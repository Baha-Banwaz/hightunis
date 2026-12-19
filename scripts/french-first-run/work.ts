// The first French run, written by hand instead of by the translation job.
//
// The English is cut into units (a description paragraph, a facility name, a
// block of a guide body, an FAQ question...). Each unit is translated once and
// kept in dictionary.json under its kind and its English, so a row whose
// English is unchanged gets its French back, and a changed paragraph shows up
// as a unit still to translate. build-sql.ts then puts the rows together from
// the database export and checks each with the job's own checkAnswer().
//
//   node scripts/french-first-run/work.ts units <source>   list the units (source: an export file, or "copy")
//   node scripts/french-first-run/work.ts next <chars> [kinds]   write and print the next batch to translate
//   node scripts/french-first-run/work.ts merge <batch>    check a translated batch and add it to the dictionary
//   node scripts/french-first-run/work.ts status           what is done and what is left
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { META_LENGTH, linksIn, numbersIn, structureOf, looksFrench, type Candidate } from "../../lib/i18n/translate.ts";
import { loadCandidates } from "./source.ts";

const DIR = dirname(fileURLToPath(import.meta.url));
const DICT = join(DIR, "dictionary.json");
const UNITS = join(DIR, "units.json");
const BATCHES = join(DIR, "batches");

/**
 * p: a description paragraph ("## " marks a heading); f: a facility name;
 * t: a short text (best for, a heading, a list item, a question, an answer);
 * m: a meta description (140-160 characters); h: a page title ending " | HighTunis";
 * b: a block of a Markdown body (paragraph, list, table, "## " heading).
 */
export type Kind = "p" | "f" | "t" | "m" | "h" | "b";
export type Unit = { kind: Kind; en: string; names: string[] };
export type Dictionary = Record<string, string>;

export const keyOf = (kind: Kind, en: string): string => `${kind}|${en}`;
export const readDictionary = (): Dictionary => (existsSync(DICT) ? JSON.parse(readFileSync(DICT, "utf8")) : {});

/** A Markdown body as blocks and the separators between them, so it can be put back together exactly. */
export function splitBody(md: string): { blocks: string[]; seps: string[] } {
  const blocks: string[] = [];
  const seps: string[] = [];
  const re = /\n\s*\n/g;
  let last = 0;
  for (const m of md.matchAll(re)) {
    blocks.push(md.slice(last, m.index));
    seps.push(m[0]);
    last = m.index! + m[0].length;
  }
  blocks.push(md.slice(last));
  return { blocks, seps };
}
export const joinBody = (blocks: string[], seps: string[]): string => blocks.map((b, i) => b + (seps[i] ?? "")).join("");

/** Every unit of a row's English, in order. */
export function unitsOf(c: Candidate): { kind: Kind; en: string }[] {
  const out: { kind: Kind; en: string }[] = [];
  const add = (kind: Kind, en: string | null | undefined) => {
    if (en && en.trim()) out.push({ kind, en });
  };
  const body = (md: string | null | undefined) => {
    if (md) for (const b of splitBody(md).blocks) add("b", b);
  };
  switch (c.entity) {
    case "hotel": {
      const e = c.english;
      e.description.forEach((p) => add("p", p));
      e.facilities.forEach((f) => add("f", f));
      add("h", e.seo_title);
      add("m", e.seo_description);
      if (e.guide) {
        add("t", e.guide.best_for);
        body(e.guide.body);
        e.guide.good_to_know.forEach((g) => add("t", g));
        e.guide.faqs.forEach((f) => (add("t", f.q), add("t", f.a)));
      }
      break;
    }
    case "guide": {
      const e = c.english;
      add("h", e.title);
      add("t", e.heading);
      add("m", e.meta_description);
      body(e.body);
      e.faqs.forEach((f) => (add("t", f.q), add("t", f.a)));
      break;
    }
    case "estate":
      body(c.english.description);
      add("h", c.english.seo_title);
      add("m", c.english.seo_description);
      break;
    case "service":
      add("t", c.english.title);
      body(c.english.description);
      break;
  }
  return out;
}

const nameOf = (c: Candidate): string | null => (c.entity === "hotel" || c.entity === "estate" ? c.name || null : null);

function collect(rows: Candidate[]): Unit[] {
  const units = new Map<string, Unit>();
  for (const c of rows) {
    const name = nameOf(c);
    for (const u of unitsOf(c)) {
      const k = keyOf(u.kind, u.en);
      const unit = units.get(k) ?? { ...u, names: [] };
      if (name && u.en.toLowerCase().includes(name.toLowerCase()) && !unit.names.includes(name)) unit.names.push(name);
      units.set(k, unit);
    }
  }
  return [...units.values()];
}

// ---------------------------------------------------------------------------
// Checks of one unit (the row as a whole is checked again in build-sql.ts).

const FIRST_PERSON_FR = /\b(nous\s+(avons|y\s+avons)\s+(séjourné|testé|visité|dormi|passé)|j['’]ai\s+(séjourné|testé|visité|dormi|passé))/i;
const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));

export function unitProblems(u: Unit, fr: string): string[] {
  const p: string[] = [];
  if (!fr.trim()) return ["empty"];
  if (fr !== fr.trim()) p.push("spaces at the start or end");
  if (!same(numbersIn(u.en), numbersIn(fr))) p.push(`numbers ${[...numbersIn(u.en)].join(",") || "-"} became ${[...numbersIn(fr)].join(",") || "-"}`);
  for (const n of u.names) if (!fr.toLowerCase().includes(n.toLowerCase())) p.push(`name "${n}" missing`);
  if (FIRST_PERSON_FR.test(fr)) p.push("first-person visit claim");
  if (linksIn(u.en).join(" ") !== linksIn(fr).join(" ")) p.push(`links ${linksIn(u.en).join(" ")} became ${linksIn(fr).join(" ")}`);
  if (u.en.startsWith("## ") !== fr.startsWith("## ")) p.push('"## " heading mark not kept');
  if (u.kind === "b" && structureOf(u.en).join("|") !== structureOf(fr).join("|")) p.push(`structure ${structureOf(u.en).join("|")} became ${structureOf(fr).join("|")}`);
  if ((u.kind === "b" || u.kind === "t" || u.kind === "p") && u.en.includes("\n") !== fr.includes("\n")) p.push("line breaks differ");
  if (u.kind === "b" && u.en.split("\n").length !== fr.split("\n").length) p.push("number of lines differs");
  if (u.kind === "m" && (fr.length < META_LENGTH.min || fr.length > META_LENGTH.max)) p.push(`meta is ${fr.length} characters`);
  if (u.kind === "h" && / \| HighTunis$/.test(u.en) && !fr.endsWith(" | HighTunis")) p.push('title must end " | HighTunis"');
  if (u.kind === "f" && fr.length > 200) p.push("facility name too long");
  if (u.en.length >= 200 && !looksFrench(fr)) p.push("does not look French");
  const bold = (s: string) => (s.match(/\*\*/g) ?? []).length;
  if (bold(u.en) !== bold(fr)) p.push("bold marks differ");
  return p;
}

// ---------------------------------------------------------------------------

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n");
const unesc = (s: string) => s.replace(/\\(\\|t|n)/g, (_, c: string) => (c === "n" ? "\n" : c === "t" ? "\t" : "\\"));

function readUnits(): Unit[] {
  return JSON.parse(readFileSync(UNITS, "utf8"));
}

function batchNames(): string[] {
  return existsSync(BATCHES) ? readdirSync(BATCHES).filter((f) => f.endsWith(".en.tsv")).map((f) => f.slice(0, -7)).sort() : [];
}

/** Units sent in a batch not yet merged, so the next batch doesn't repeat them. */
function pendingKeys(): Set<string> {
  const keys = new Set<string>();
  for (const b of batchNames()) {
    if (existsSync(join(BATCHES, `${b}.merged`))) continue;
    for (const line of readFileSync(join(BATCHES, `${b}.en.tsv`), "utf8").split("\n").filter(Boolean)) {
      const [, kind, en] = line.split("\t");
      keys.add(keyOf(kind as Kind, unesc(en!)));
    }
  }
  return keys;
}

// Commands run only when this file is run, not when build-sql.ts imports it.
const isMain = !!process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
const [cmd, ...args] = isMain ? process.argv.slice(2) : [];

if (cmd === "units") {
  const rows = await loadCandidates(args[0] ?? "copy");
  const units = collect(rows);
  writeFileSync(UNITS, JSON.stringify(units, null, 1));
  const by = (k: Kind) => units.filter((u) => u.kind === k);
  console.log(`${rows.length} rows, ${units.length} distinct units:`, (["p", "f", "t", "m", "h", "b"] as Kind[]).map((k) => `${k} ${by(k).length} (${by(k).reduce((n, u) => n + u.en.length, 0)} chars)`).join(", "));
} else if (cmd === "next") {
  const max = Number(args[0] ?? 8000);
  const kinds = args[1] ? new Set(args[1].split("")) : null;
  const dict = readDictionary();
  const pending = pendingKeys();
  const todo = readUnits().filter((u) => !(keyOf(u.kind, u.en) in dict) && !pending.has(keyOf(u.kind, u.en)) && (!kinds || kinds.has(u.kind)));
  const pick: Unit[] = [];
  let chars = 0;
  for (const u of todo) {
    if (pick.length && chars + u.en.length > max) break;
    pick.push(u);
    chars += u.en.length;
  }
  if (!pick.length) {
    console.log("nothing left");
    process.exit(0);
  }
  mkdirSync(BATCHES, { recursive: true });
  const name = String(batchNames().length + 1).padStart(3, "0");
  writeFileSync(join(BATCHES, `${name}.en.tsv`), pick.map((u, i) => `${i + 1}\t${u.kind}\t${esc(u.en)}`).join("\n") + "\n");
  console.log(`batch ${name}: ${pick.length} units, ${chars} chars, ${todo.length - pick.length} left after it`);
  for (const [i, u] of pick.entries()) console.log(`${i + 1}\t${u.kind}${u.names.length ? `[${u.names.join("; ")}]` : ""}\t${esc(u.en)}`);
} else if (cmd === "merge") {
  const name = args[0]!.padStart(3, "0");
  const en = readFileSync(join(BATCHES, `${name}.en.tsv`), "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
  const fr = new Map(
    readFileSync(join(BATCHES, `${name}.fr.tsv`), "utf8")
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => {
        const i = l.indexOf("\t");
        return [l.slice(0, i).trim(), unesc(l.slice(i + 1))] as const;
      }),
  );
  const all = new Map(readUnits().map((u) => [keyOf(u.kind, u.en), u]));
  const dict = readDictionary();
  const problems: string[] = [];
  const add: Dictionary = {};
  for (const [id, kind, text] of en) {
    const english = unesc(text!);
    const u = all.get(keyOf(kind as Kind, english)) ?? { kind: kind as Kind, en: english, names: [] };
    const f = fr.get(id!);
    if (f === undefined) {
      problems.push(`${id}: no French`);
      continue;
    }
    const p = unitProblems(u, f);
    if (p.length) problems.push(`${id} (${kind}): ${p.join("; ")}`);
    else add[keyOf(u.kind, u.en)] = f;
  }
  for (const id of fr.keys()) if (!en.some(([i]) => i === id)) problems.push(`${id}: not in the batch`);
  Object.assign(dict, add);
  writeFileSync(DICT, JSON.stringify(dict, null, 1));
  if (!problems.length) writeFileSync(join(BATCHES, `${name}.merged`), "");
  console.log(`batch ${name}: ${Object.keys(add).length} of ${en.length} added${problems.length ? `; ${problems.length} to fix:\n${problems.join("\n")}` : ""}`);
} else if (cmd === "status") {
  const dict = readDictionary();
  const units = readUnits();
  for (const k of ["p", "f", "t", "m", "h", "b"] as Kind[]) {
    const all = units.filter((u) => u.kind === k);
    const left = all.filter((u) => !(keyOf(k, u.en) in dict));
    console.log(`${k}: ${all.length - left.length}/${all.length} done, ${left.reduce((n, u) => n + u.en.length, 0)} chars left`);
  }
} else if (isMain) {
  console.log("usage: units <source> | next <chars> [kinds] | merge <batch> | status");
}
