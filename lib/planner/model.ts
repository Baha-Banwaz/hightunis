// Which model the planner runs on, and what each one accepts.
//
// Claude Sonnet 5.5, called directly, unless the server env var
// PLANNER_MODEL names another model. A name with a slash
// ("creator/model", e.g. google/gemini-4-hydrogen) is a Vercel AI Gateway
// model: it is called through the gateway's Anthropic-compatible Messages
// API, so the loop, the tools and the stored conversations stay the same.
// Meant for trying another model on a preview deployment while production
// stays on Claude.

export const DEFAULT_PLANNER_MODEL = "claude-sonnet-5-5";
export const AI_GATEWAY_BASE_URL = "https://ai-gateway.vercel.sh";

/** USD per million tokens. */
export type Prices = { input: number; output: number; cacheRead: number; cacheWrite: number };

const SONNET_5_5: Prices = { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 };

/** List prices, for the usage log only. */
const PRICES: Record<string, Prices> = {
  "claude-sonnet-5-5": SONNET_5_5,
  "anthropic/claude-sonnet-5-5": SONNET_5_5,
  // Implicit caching: cache reads are discounted and writes cost nothing extra.
  "google/gemini-4-hydrogen": { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 0 },
};

export type PlannerModel = {
  id: string;
  /** Called through Vercel AI Gateway instead of the Anthropic API. */
  viaGateway: boolean;
  /** Claude takes prompt-cache breakpoints; other models cache on their own. */
  isClaude: boolean;
  /** Null when the price is not known: the usage log then leaves the cost out. */
  prices: Prices | null;
};

export function plannerModel(configured: string | undefined): PlannerModel {
  const id = configured?.trim() || DEFAULT_PLANNER_MODEL;
  const viaGateway = id.includes("/");
  return {
    id,
    viaGateway,
    isClaude: viaGateway ? id.startsWith("anthropic/") : true,
    prices: PRICES[id] ?? null,
  };
}
