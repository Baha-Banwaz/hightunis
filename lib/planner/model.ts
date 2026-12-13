// Which model the planner runs on, which one stands in when it fails, and
// what each one accepts.
//
// Claude Sonnet 5.5, called directly, unless the server env var
// PLANNER_MODEL names another model:
//   - "gemini-…" (no slash) is Google's Gemini API, called directly with
//     GEMINI_API_KEY through Google's OpenAI-compatible endpoint
//     (lib/planner/gemini.ts);
//   - "creator/model" (e.g. google/gemini-4-hydrogen) is a Vercel AI Gateway
//     model, called through the gateway's Anthropic-compatible Messages API.
// When the configured model fails or declines a request, Claude Haiku 5.5
// (or PLANNER_BACKUP_MODEL) answers instead, so a guest is not left with
// nothing.

export const DEFAULT_PLANNER_MODEL = "claude-sonnet-5-5";
export const BACKUP_PLANNER_MODEL = "claude-haiku-5-5";
export const AI_GATEWAY_BASE_URL = "https://ai-gateway.vercel.sh";
/** Google's OpenAI-compatible endpoint: it takes the API key as a Bearer token. */
export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

/** USD per million tokens. */
export type Prices = { input: number; output: number; cacheRead: number; cacheWrite: number };

const SONNET_5_5: Prices = { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 };
// Implicit caching: cache reads are discounted and writes cost nothing extra.
const GEMINI_4_HYDROGEN: Prices = { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 0 };

/** List prices, for the usage log only. */
const PRICES: Record<string, Prices> = {
  "claude-sonnet-5-5": SONNET_5_5,
  "anthropic/claude-sonnet-5-5": SONNET_5_5,
  // The rate for prompts of 100K tokens or fewer, which a planner turn stays under.
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "gemini-4-hydrogen": GEMINI_4_HYDROGEN,
  "google/gemini-4-hydrogen": GEMINI_4_HYDROGEN,
};

export type Provider = "anthropic" | "gateway" | "google";

export type PlannerModel = {
  id: string;
  provider: Provider;
  /** Called through Vercel AI Gateway instead of the Anthropic API. */
  viaGateway: boolean;
  /** Claude takes prompt-cache breakpoints; other models cache on their own. */
  isClaude: boolean;
  /**
   * The Anthropic API's own server-side fallback on a refusal. Claude Haiku
   * 5.5 has none and rejects the setting.
   */
  serverFallback: boolean;
  /** Null when the price is not known: the usage log then leaves the cost out. */
  prices: Prices | null;
};

export function plannerModel(configured: string | undefined): PlannerModel {
  const id = configured?.trim() || DEFAULT_PLANNER_MODEL;
  const provider: Provider = id.includes("/") ? "gateway" : id.startsWith("gemini-") ? "google" : "anthropic";
  return {
    id,
    provider,
    viaGateway: provider === "gateway",
    isClaude: provider === "gateway" ? id.startsWith("anthropic/") : provider === "anthropic",
    serverFallback: provider === "anthropic" && !id.startsWith("claude-haiku-"),
    prices: PRICES[id] ?? null,
  };
}

/** The model that answers when `primary` fails; null when it would be the same model. */
export function backupModel(primary: PlannerModel, configured?: string): PlannerModel | null {
  const backup = plannerModel(configured?.trim() || BACKUP_PLANNER_MODEL);
  return backup.id === primary.id ? null : backup;
}
