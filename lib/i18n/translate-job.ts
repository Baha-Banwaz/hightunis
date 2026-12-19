// The French translation run (translate.ts) against the real services: the
// database with the service-role key, Claude and Nuitee. Used by "Translate
// to French" in Admin, the nightly cron and `npm run translate:fr`.
// Refreshing the pages is the caller's (translate-publish.ts): the command
// line runs outside Next.
//
// Server only: it holds the service-role, Anthropic and Nuitee keys.

import Anthropic from "@anthropic-ai/sdk";
import { supabaseAdmin } from "../supabase-admin.ts";
import { hotelDetails } from "../hotels/liteapi-content.ts";
import {
  TRANSLATION_MODEL,
  estateCandidate,
  guideCandidate,
  hotelCandidate,
  runTranslation,
  serviceCandidate,
  type Candidate,
  type Entity,
  type RunOptions,
  type RunResult,
  type TranslationStore,
  type Translator,
} from "./translate.ts";

/** The run cannot start here: no Claude key, or the French columns are missing. */
export class TranslationUnavailable extends Error {}

const TABLES: Record<Entity, { table: string; key: string }> = {
  hotel: { table: "hotels", key: "slug" },
  guide: { table: "guides", key: "slug" },
  estate: { table: "properties", key: "id" },
  service: { table: "services", key: "id" },
};

const MISSING = new Set(["42703", "42P01", "PGRST204", "PGRST205"]);

function failed(what: string, error: { code?: string; message: string }): never {
  if (error.code && MISSING.has(error.code)) throw new TranslationUnavailable("The French columns are missing: run supabase-phase15-french.sql first.");
  throw new Error(`Reading ${what}: ${error.message}`);
}

const FR = "fr_status, fr_source_hash";

async function load(kinds: readonly Entity[]): Promise<Candidate[]> {
  const out: Candidate[] = [];
  if (kinds.includes("guide")) {
    const { data, error } = await supabaseAdmin
      .from("guides")
      .select(`slug, title, heading, meta_description, body, faqs, ${FR}`)
      .order("slug", { ascending: true });
    if (error) failed("guides", error);
    out.push(...(data ?? []).map((r) => guideCandidate(r)));
  }
  if (kinds.includes("hotel")) {
    // Only the stays the site shows; a stay that comes back later is
    // translated then. The best ones first, so they get French soonest.
    const { data, error } = await supabaseAdmin
      .from("hotels")
      .select(
        `liteapi_id, slug, name, city, description, facilities, seo_title, seo_description, guide_best_for, guide_body, guide_good_to_know, guide_faqs, facilities_fr, ${FR}`,
      )
      .eq("in_feed", true)
      .eq("hidden", false)
      .order("featured", { ascending: false })
      .order("featured_order", { ascending: true, nullsFirst: false })
      .order("rating", { ascending: false, nullsFirst: false });
    if (error) failed("hotels", error);
    out.push(...(data ?? []).map((r) => hotelCandidate(r)));
  }
  if (kinds.includes("estate")) {
    const { data, error } = await supabaseAdmin
      .from("properties")
      .select(`id, slug, name, location, description, seo_title, seo_description, ${FR}`)
      .eq("published", true)
      .order("order", { ascending: true });
    if (error) failed("estates", error);
    out.push(...(data ?? []).map((r) => estateCandidate(r)));
  }
  if (kinds.includes("service")) {
    const { data, error } = await supabaseAdmin
      .from("services")
      .select(`id, title, description, ${FR}`)
      .eq("published", true)
      .order("order", { ascending: true });
    if (error) failed("services", error);
    out.push(...(data ?? []).map((r) => serviceCandidate(r)));
  }
  return out;
}

export const supabaseStore: TranslationStore = {
  load,
  async save(c, columns) {
    const { table, key } = TABLES[c.entity];
    // Never over a row a person marked reviewed in the meantime.
    const { data, error } = await supabaseAdmin
      .from(table)
      .update(columns)
      .eq(key, c.key)
      .or("fr_status.is.null,fr_status.eq.machine")
      .select(key);
    if (error) throw new Error(error.message);
    return data && data.length ? "saved" : "changed";
  },
  async markStale(rows) {
    for (const entity of Object.keys(TABLES) as Entity[]) {
      const keys = rows.filter((r) => r.entity === entity).map((r) => r.key);
      if (!keys.length) continue;
      const { table, key } = TABLES[entity];
      const { error } = await supabaseAdmin.from(table).update({ fr_status: "stale" }).in(key, keys).eq("fr_status", "reviewed");
      if (error) console.error(`[translate-fr] marking stale in ${table} failed:`, error.message);
    }
  },
};

/** Claude, answering in the JSON shape asked for. */
export function claudeTranslator(apiKey: string): Translator {
  const client = new Anthropic({ apiKey, maxRetries: 2, timeout: 180_000 });
  return async ({ system, prompt, schema, maxTokens }) => {
    const message = await client.messages
      .stream({
        model: TRANSLATION_MODEL,
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content: prompt }],
        output_config: { effort: "low", format: { type: "json_schema", schema } },
      })
      .finalMessage();
    if (message.stop_reason === "max_tokens") throw new Error("the answer was cut off");
    if (message.stop_reason === "refusal") throw new Error("Claude declined this text");
    const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    return { json: JSON.parse(text), usage: { input: message.usage.input_tokens, output: message.usage.output_tokens } };
  };
}

/** Nuitee's description of a stay in French (null: none to be had). */
function nuiteeFrench(apiKey: string) {
  return async (liteapiId: string): Promise<string[] | null> =>
    (await hotelDetails(liteapiId, { apiKey, language: "fr", retries: 1, timeoutMs: 12_000 })).description;
}

export async function runFrenchTranslationJob(options: RunOptions = {}): Promise<RunResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey && !options.dryRun) throw new TranslationUnavailable("ANTHROPIC_API_KEY is not set here, so nothing can be translated.");
  const liteapiKey = process.env.LITEAPI_KEY;
  const translate: Translator = apiKey
    ? claudeTranslator(apiKey)
    : async () => {
        throw new TranslationUnavailable("ANTHROPIC_API_KEY is not set here.");
      };
  return runTranslation(
    { store: supabaseStore, translate, nuiteeFrench: liteapiKey ? nuiteeFrench(liteapiKey) : undefined, log: (line) => console.warn(line) },
    options,
  );
}
