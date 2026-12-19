import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SYSTEM_PROMPT,
  acceptNuiteeFrench,
  checkAnswer,
  decide,
  estateCandidate,
  facilityDictionary,
  fieldsFor,
  frenchPageUrls,
  guideCandidate,
  hotelCandidate,
  looksFrench,
  numbersIn,
  promptFor,
  runTranslation,
  schemaFor,
  serviceCandidate,
  sourceHash,
  structureOf,
  summaryLine,
  type Candidate,
  type Field,
  type TranslateRequest,
  type TranslationStore,
} from "./translate.ts";

// ---------------------------------------------------------------- fixtures

const EN_DESC = [
  "## A house in the medina",
  "Dar El Jeld is a 19th-century palace in the medina of Tunis, with 15 rooms around two courtyards and a spa.",
  "The terrace looks over the rooftops, and the restaurant serves Tunisian cooking every evening from 19:30.",
];
const FR_DESC = [
  "## Une maison dans la médina",
  "Dar El Jeld est un palais du 19e siècle dans la médina de Tunis, avec 15 chambres autour de deux cours et un spa.",
  "La terrasse donne sur les toits, et le restaurant sert une cuisine tunisienne tous les soirs à partir de 19 h 30.",
];

function hotelRow(over: Record<string, unknown> = {}) {
  return {
    liteapi_id: "lp1",
    slug: "dar-el-jeld",
    name: "Dar El Jeld",
    city: "Tunis",
    description: EN_DESC,
    facilities: ["Free WiFi", "Spa"],
    seo_title: null,
    seo_description: null,
    guide_best_for: null,
    guide_body: null,
    guide_good_to_know: null,
    guide_faqs: null,
    facilities_fr: null,
    fr_status: null,
    fr_source_hash: null,
    ...over,
  };
}

/** The French a well-behaved Claude gives for the fields asked. */
function goodFrench(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key === "description") out[key] = FR_DESC;
    else if (key === "facilities") out[key] = (value as string[]).map((f) => ({ "Free WiFi": "Wi-Fi gratuit", Spa: "Spa", "Outdoor pool": "Piscine extérieure" })[f] ?? `${f} (fr)`);
    else if (key === "seo_description") out[key] = "Dar El Jeld, palais du 19e siècle au cœur de la médina de Tunis : 15 chambres autour de deux cours, un spa et une terrasse sur les toits de la ville.";
    else if (key === "seo_title") out[key] = "Dar El Jeld, palais dans la médina de Tunis | HighTunis";
    else if (key === "guide_body") out[key] = "Le meilleur des **dars** de la médina. Voir [nos séjours](/listings/dar-el-jeld).";
    else if (key === "guide_best_for") out[key] = "Les couples";
    else if (key === "guide_good_to_know") out[key] = (value as string[]).map((_, i) => `Bon à savoir ${i}`);
    else if (key === "guide_faqs") out[key] = (value as { q: string; a: string }[]).map(() => ({ q: "Une question ?", a: "Une réponse." }));
    else out[key] = `${value} (fr)`;
  }
  return out;
}

/** The English fields of a request, read back from its prompt. */
function fieldsOf(req: TranslateRequest): Record<string, unknown> {
  const m = /English fields, as JSON:\n([\s\S]*?)\n\n(?:Your previous|Answer with)/.exec(req.prompt);
  return JSON.parse(m![1]!);
}

function fakeStore(rows: Candidate[]) {
  const saved = new Map<string, Record<string, unknown>>();
  const stale: string[] = [];
  const store: TranslationStore & { saved: typeof saved; stale: string[] } = {
    saved,
    stale,
    async load(kinds) {
      return rows.filter((r) => kinds.includes(r.entity));
    },
    async save(c, columns) {
      saved.set(`${c.entity}:${c.key}`, columns);
      return "saved";
    },
    async markStale(list) {
      stale.push(...list.map((c) => `${c.entity}:${c.key}`));
    },
  };
  return store;
}

// ---------------------------------------------------------------- fingerprints and status

test("the fingerprint ignores key order and changes with the English", () => {
  assert.equal(sourceHash({ a: 1, b: ["x", "y"] }), sourceHash({ b: ["x", "y"], a: 1 }));
  assert.notEqual(sourceHash({ a: "One" }), sourceHash({ a: "One." }));
  assert.equal(sourceHash({ a: 1 }).length, 32);
});

test("status rules: reviewed is never overwritten, and goes stale when the English changes", () => {
  assert.equal(decide(null, null, "h1"), "translate");
  assert.equal(decide("machine", "h1", "h1"), "keep");
  assert.equal(decide("machine", "h0", "h1"), "translate");
  assert.equal(decide("reviewed", "h1", "h1"), "keep");
  assert.equal(decide("reviewed", "h0", "h1"), "mark-stale");
  assert.equal(decide("reviewed", null, "h1"), "keep");
  assert.equal(decide("stale", "h0", "h1"), "keep");
});

// ---------------------------------------------------------------- checks

test("numbers: digits without leading zeros; times may take the French form", () => {
  assert.deepEqual([...numbersIn("From 15:00, 1,956 reviews, 9.2")], ["15", "1", "956", "9", "2"]);
  assert.deepEqual([...numbersIn("à partir de 15 h 00")], ["15"]);
});

test("Nuitee's French is used only when it is French and not the English again", () => {
  assert.equal(acceptNuiteeFrench(null, EN_DESC), null);
  assert.equal(acceptNuiteeFrench([], EN_DESC), null);
  assert.equal(acceptNuiteeFrench(EN_DESC, EN_DESC), null);
  assert.equal(acceptNuiteeFrench(["The hotel offers a pool and a spa for the guests of the resort."], EN_DESC), null);
  assert.deepEqual(acceptNuiteeFrench([...FR_DESC, "Réservez dès maintenant !"], EN_DESC), FR_DESC);
  assert.equal(looksFrench(EN_DESC.join(" ")), false);
  assert.equal(looksFrench(FR_DESC.join(" ")), true);
});

test("Markdown structure: blocks and line kinds, not line wrapping", () => {
  const md = "## Area\n\nFirst line\nsame paragraph.\n\n- one\n- two\n\n| A | B |\n| --- | --- |\n| x | y |";
  assert.deepEqual(structureOf(md), ["h2", "p", "li li", "table2 table2 table2"]);
  assert.deepEqual(structureOf("## Quartier\n\nUne seule ligne.\n\n- un\n- deux\n\n| A | B |\n| --- | --- |\n| x | y |"), structureOf(md));
  assert.notDeepEqual(structureOf("## Quartier\n\nUne ligne.\n\n- un"), structureOf(md));
});

const field = (over: Partial<Field>): Field => ({ key: "body", kind: "markdown", value: "", max: 20000, ...over });

test("checks: links, structure, numbers, names, first person, lengths, lists", () => {
  const body = field({ value: "See [Dar El Jeld](/listings/dar-el-jeld), 15 rooms.\n\n- One\n- Two" });
  const ok = checkAnswer([body], { body: "Voir [Dar El Jeld](/listings/dar-el-jeld), 15 chambres.\n\n- Un\n- Deux" }, "Dar El Jeld");
  assert.deepEqual(ok, []);

  const msgs = (answer: unknown, fields: Field[] = [body], name: string | null = "Dar El Jeld") => checkAnswer(fields, answer, name).map((i) => i.message).join(" | ");
  assert.match(msgs({ body: "Voir [Dar El Jeld](/fr/listings/dar-el-jeld), 15 chambres.\n\n- Un\n- Deux" }), /link address/);
  assert.match(msgs({ body: "Voir [Dar El Jeld](/listings/dar-el-jeld), 15 chambres. Un, deux." }), /structure/);
  assert.match(msgs({ body: "Voir [Dar El Jeld](/listings/dar-el-jeld), quinze chambres.\n\n- Un\n- Deux" }), /lost these numbers: 15/);
  assert.match(msgs({ body: "Voir [Dar El Jeld](/listings/dar-el-jeld), 15 chambres et 3 piscines.\n\n- Un\n- Deux" }), /numbers the English doesn't: 3/);
  assert.match(msgs({ body: "Voir [la maison](/listings/dar-el-jeld), 15 chambres.\n\n- Un\n- Deux" }), /name "Dar El Jeld"/);
  assert.match(
    msgs({ body: "Nous avons séjourné au [Dar El Jeld](/listings/dar-el-jeld), 15 chambres.\n\n- Un\n- Deux" }),
    /first-person/,
  );
  assert.match(msgs({}), /missing or empty/);
  assert.match(msgs("not an object"), /not a JSON object/);

  const list = field({ key: "guide_good_to_know", kind: "list", value: ["One", "Two"], max: 30 });
  assert.match(msgs({ guide_good_to_know: ["Un"] }, [list]), /has 1 items; it must have 2/);
  const paras = field({ key: "description", kind: "paragraphs", value: ["## Title", "Text."], max: 60 });
  assert.match(msgs({ description: ["Titre", "Texte."] }, [paras]), /keeps the "## "/);
});

test("checks: meta descriptions are 140-160 characters; an SEO override may be dropped, a guide's meta may not", () => {
  const meta = (droppable: boolean) => field({ key: "seo_description", kind: "meta", value: "x".repeat(150), max: 320, droppable });
  const [issue] = checkAnswer([meta(true)], { seo_description: "Trop court." }, null);
  assert.match(issue!.message, /must be 140 to 160/);
  assert.equal(issue!.droppable, true);
  assert.equal(checkAnswer([meta(false)], { seo_description: "Trop court." }, null)[0]!.droppable, false);
  assert.deepEqual(checkAnswer([meta(true)], { seo_description: "é".repeat(150) }, null), []);

  const title = field({ key: "seo_title", kind: "title", value: "Dar El Jeld in the medina | HighTunis", max: 120 });
  assert.match(checkAnswer([title], { seo_title: "Dar El Jeld dans la médina" }, null)[0]!.message, /end with " \| HighTunis"/);
});

test("checks: English left in the answer is caught", () => {
  const paras = field({ key: "description", kind: "paragraphs", value: EN_DESC, max: 60 });
  assert.match(checkAnswer([paras], { description: EN_DESC }, "Dar El Jeld").map((i) => i.message).join(" "), /not in French/);
});

// ---------------------------------------------------------------- requests

test("the request: only the fields to translate, a schema of the same shape, the rules in the system prompt", () => {
  const c = hotelCandidate(hotelRow({ seo_title: "Dar El Jeld | HighTunis", guide_body: "Body.", guide_best_for: "Couples", guide_faqs: [{ q: "Q?", a: "A." }] }));
  const fields = fieldsFor(c, { descriptionFr: FR_DESC, newFacilities: ["Spa"] });
  assert.deepEqual(
    fields.map((f) => f.key),
    ["facilities", "seo_title", "guide_best_for", "guide_body", "guide_faqs"],
  );
  const schema = schemaFor(fields) as { required: string[]; additionalProperties: boolean; properties: Record<string, { type: string }> };
  assert.deepEqual(schema.required, ["facilities", "seo_title", "guide_best_for", "guide_body", "guide_faqs"]);
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.properties.guide_faqs!.type, "array");
  const prompt = promptFor(c, fields, ["Fix this."]);
  assert.match(prompt, /Its name, kept exactly as written: Dar El Jeld/);
  assert.match(prompt, /Fix this\./);
  assert.match(SYSTEM_PROMPT, /"vous"/);
  assert.match(SYSTEM_PROMPT, /Sidi Bou Saïd/);
});

test("candidates from rows: guides, estates and services", () => {
  const g = guideCandidate({ slug: "where-to-stay-in-tunis", title: "T", heading: "H", meta_description: "M", body: "B", faqs: [{ q: "Q", a: "A" }, { q: "", a: "x" }] });
  assert.equal(g.entity === "guide" && g.english.faqs.length, 1);
  const e = estateCandidate({ id: "e1", slug: "villa-x", name: "Villa X", description: "Text", seo_title: "" });
  assert.equal(e.entity === "estate" && e.english.seo_title, null);
  const s = serviceCandidate({ id: "s1", title: "Events", description: null });
  assert.equal(s.key, "s1");
});

// ---------------------------------------------------------------- a run

test("a run: Nuitee's French first, known facilities reused, kept and reviewed rows untouched", async () => {
  const keptRow = hotelRow({ slug: "kept", name: "Kept", liteapi_id: "lp2", facilities: ["Free WiFi", "Outdoor pool"], description: ["Kept."] });
  const kept = hotelCandidate({ ...keptRow, fr_status: "machine", facilities_fr: ["Wi-Fi gratuit", "Piscine extérieure"] });
  (kept as { fr_source_hash: string | null }).fr_source_hash = sourceHash(kept.english);
  const reviewed = hotelCandidate(hotelRow({ slug: "reviewed", name: "Reviewed", fr_status: "reviewed", fr_source_hash: "old" }));
  const fresh = hotelCandidate(hotelRow({ facilities: ["Free WiFi", "Outdoor pool", "Spa"] }));
  const englishOnly = hotelCandidate(hotelRow({ slug: "english-only", name: "English Only", liteapi_id: "lp3", description: EN_DESC.map((p) => p.replace("Dar El Jeld", "English Only")) }));
  const store = fakeStore([kept, reviewed, fresh, englishOnly]);

  const requests: TranslateRequest[] = [];
  const result = await runTranslation(
    {
      store,
      translate: async (req) => {
        requests.push(req);
        const fields = fieldsOf(req);
        const out = goodFrench(fields);
        if ("description" in fields) out.description = FR_DESC.map((p) => p.replace("Dar El Jeld", "English Only"));
        return { json: out, usage: { input: 1000, output: 500 } };
      },
      nuiteeFrench: async (id) => (id === "lp1" ? FR_DESC : id === "lp3" ? EN_DESC : null),
    },
    { concurrency: 1 },
  );

  assert.deepEqual(result.done.map((d) => d.id), ["hotel:dar-el-jeld", "hotel:english-only"]);
  assert.deepEqual(result.staled, ["hotel:reviewed"]);
  assert.deepEqual(store.stale, ["hotel:reviewed"]);
  assert.equal(result.left, 0);
  assert.equal(result.todo, 2);

  // Dar El Jeld: the description from Nuitee; only "Spa" went to Claude.
  const dar = store.saved.get("hotel:dar-el-jeld")!;
  assert.deepEqual(dar.description_fr, FR_DESC);
  assert.equal(dar.fr_description_source, "nuitee");
  assert.deepEqual(dar.facilities_fr, ["Wi-Fi gratuit", "Piscine extérieure", "Spa"]);
  assert.equal(dar.fr_status, "machine");
  assert.equal(dar.fr_source_hash, sourceHash(fresh.english));
  assert.deepEqual(fieldsOf(requests[0]!), { facilities: ["Spa"] });

  // Nuitee answered in English: Claude translated the description.
  const other = store.saved.get("hotel:english-only")!;
  assert.equal(other.fr_description_source, "claude");
  assert.ok("description" in fieldsOf(requests[1]!));
  assert.equal(result.done[1]!.description, "claude");

  assert.equal(store.saved.has("hotel:kept"), false);
  assert.equal(store.saved.has("hotel:reviewed"), false);
  assert.deepEqual(result.tokens, { input: 2000, output: 1000 });
  assert.match(summaryLine(result), /done 2, left 0, failed 0 \(descriptions from Nuitee 1\) · marked stale 1 · 2k in, 1k out, about \$0\.01/);
});

test("a run: a failed check is sent back once with the problems; twice failed leaves the row untranslated", async () => {
  const guide = guideCandidate({
    slug: "where-to-stay-in-tunis",
    title: "Where to stay in Tunis",
    heading: "Where to stay in Tunis",
    meta_description: "m".repeat(150),
    body: "## The medina\n\nSee [Dar El Jeld](/listings/dar-el-jeld).",
    faqs: [],
  });
  const good = {
    title: "Où loger à Tunis",
    heading: "Où loger à Tunis",
    meta_description: "é".repeat(150),
    body: "## La médina\n\nVoir [Dar El Jeld](/listings/dar-el-jeld).",
  };

  // Wrong length first, right after the problems are listed.
  let store = fakeStore([guide]);
  const prompts: string[] = [];
  let result = await runTranslation({
    store,
    translate: async (req) => {
      prompts.push(req.prompt);
      return { json: prompts.length === 1 ? { ...good, meta_description: "Trop court." } : good };
    },
  });
  assert.equal(result.done.length, 1);
  assert.match(prompts[1]!, /previous French had these problems[\s\S]*140 to 160/);
  assert.deepEqual(store.saved.get("guide:where-to-stay-in-tunis")!.faqs_fr, []);
  assert.equal(store.saved.get("guide:where-to-stay-in-tunis")!.body_fr, good.body);
  assert.deepEqual(frenchPageUrls(result.done, "https://x"), ["https://x/fr/guides/ou-loger-a-tunis", "https://x/guides/where-to-stay-in-tunis", "https://x/fr/guides"]);

  // Wrong twice (a guide's meta can't be dropped): nothing saved.
  store = fakeStore([guide]);
  const logs: string[] = [];
  result = await runTranslation({ store, translate: async () => ({ json: { ...good, meta_description: "Trop court." } }), log: (l) => logs.push(l) });
  assert.equal(result.done.length, 0);
  assert.equal(result.failed.length, 1);
  assert.match(result.failed[0]!.reason, /140 to 160/);
  assert.equal(store.saved.size, 0);
  assert.match(logs[0]!, /\[translate-fr\] failed guide:where-to-stay-in-tunis/);

  // Claude erroring twice: failed, with the error.
  store = fakeStore([guide]);
  result = await runTranslation({ store, translate: async () => Promise.reject(new Error("overloaded")) });
  assert.match(result.failed[0]!.reason, /overloaded/);
});

test("a run: an SEO override that fails twice is left out, the rest is saved", async () => {
  const c = estateCandidate({ id: "e1", slug: "villa-x", name: "Villa X", description: "Villa X has 4 bedrooms and a pool by the sea, a garden and a terrace for the evenings, with a cook on request for every meal of the day and a driver.", seo_description: "s".repeat(150) });
  const store = fakeStore([c]);
  const result = await runTranslation({
    store,
    translate: async () => ({
      json: { description: "Villa X a 4 chambres et une piscine au bord de la mer, un jardin et une terrasse pour les soirées, avec un cuisinier sur demande pour tous les repas et un chauffeur.", seo_description: "Trop court." },
    }),
  });
  assert.deepEqual(result.done[0]!.dropped, ["seo_description"]);
  const saved = store.saved.get("estate:e1")!;
  assert.equal(saved.seo_description_fr, null);
  assert.match(saved.description_fr as string, /^Villa X a 4 chambres/);
});

test("a run: no new row after the time budget; skipped rows and dry runs", async () => {
  const rows = ["a", "b", "c"].map((s) => serviceCandidate({ id: s, title: `Service ${s}` }));
  let clock = 0;
  const store = fakeStore(rows);
  const result = await runTranslation(
    { store, translate: async (req) => ((clock += 100), { json: goodFrench(fieldsOf(req)) }), now: () => clock },
    { startWithinMs: 150, concurrency: 1, skip: ["service:c"] },
  );
  assert.deepEqual(result.done.map((d) => d.id), ["service:a", "service:b"]);
  assert.equal(result.left, 0);

  clock = 0;
  const later = await runTranslation(
    { store: fakeStore(rows), translate: async (req) => ((clock += 100), { json: goodFrench(fieldsOf(req)) }), now: () => clock },
    { startWithinMs: 50, concurrency: 1 },
  );
  assert.equal(later.done.length, 1);
  assert.equal(later.left, 2);

  const dry = await runTranslation({ store: fakeStore(rows), translate: async () => assert.fail("no call in a dry run") }, { dryRun: true });
  assert.deepEqual(dry.pending, ["service:a (Service a)", "service:b (Service b)", "service:c (Service c)"]);
  assert.equal(dry.left, 3);
});

test("a run: a row marked reviewed while it was being translated is left alone", async () => {
  const store = fakeStore([serviceCandidate({ id: "s1", title: "Events" })]);
  store.save = async () => "changed";
  const result = await runTranslation({ store, translate: async (req) => ({ json: goodFrench(fieldsOf(req)) }) });
  assert.deepEqual(result.changed, ["service:s1"]);
  assert.equal(result.done.length, 0);
});

test("the facility dictionary trusts only French made from the current English", () => {
  const good = hotelCandidate(hotelRow({ facilities_fr: ["Wi-Fi gratuit", "Spa"], fr_status: "machine" }));
  (good as { fr_source_hash: string | null }).fr_source_hash = sourceHash(good.english);
  const outdated = hotelCandidate(hotelRow({ slug: "b", facilities: ["Spa", "Free WiFi"], facilities_fr: ["Wi-Fi gratuit", "Spa"], fr_status: "machine", fr_source_hash: "old" }));
  const dict = facilityDictionary([outdated, good]);
  assert.equal(dict.get("Free WiFi"), "Wi-Fi gratuit");
  assert.equal(dict.get("Spa"), "Spa");
  assert.equal(dict.size, 2);
});

test("a guide's French title keeps its \" | HighTunis\" ending, as the page uses it whole", () => {
  const g = guideCandidate({ slug: "where-to-stay-in-tunis", title: "Where to Stay in Tunis | HighTunis", heading: "Where to Stay in Tunis", meta_description: "m", body: "B" });
  const title = fieldsFor(g, { descriptionFr: null, newFacilities: [] }).find((f) => f.key === "title")!;
  assert.equal(title.kind, "title");
  assert.equal(title.droppable, false);
  assert.match(checkAnswer([title], { title: "Où loger à Tunis" }, null)[0]!.message, /end with " \| HighTunis"/);
  assert.deepEqual(checkAnswer([title], { title: "Où loger à Tunis | HighTunis" }, null), []);
});
