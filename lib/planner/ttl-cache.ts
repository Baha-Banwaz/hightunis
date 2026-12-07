// A small time-limited cache for supplier searches.
//
// In-memory, so each serverless instance keeps its own (the same limitation
// as lib/rate-limit.ts). That is enough for its purpose: a guest refining a
// plan re-runs the same searches within minutes, and serving those from
// memory keeps LiteAPI's search-to-book ratio down.

type Entry<V> = { value: V; expiresAt: number };

export class TtlCache<V> {
  private entries = new Map<string, Entry<V>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  // Plain fields, not parameter properties: node --test strips types and
  // cannot run TypeScript-only syntax.
  constructor(ttlMs: number, maxEntries = 500) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  get(key: string, now = Date.now()): V | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (now >= entry.expiresAt) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: V, now = Date.now()): void {
    if (this.entries.size >= this.maxEntries) {
      for (const [k, e] of this.entries) if (now >= e.expiresAt) this.entries.delete(k);
      // Still full: drop the oldest insertion (Map keeps insertion order).
      if (this.entries.size >= this.maxEntries) {
        const oldest = this.entries.keys().next().value;
        if (oldest !== undefined) this.entries.delete(oldest);
      }
    }
    this.entries.set(key, { value, expiresAt: now + this.ttlMs });
  }
}

/** A stable key: object keys sorted, so {a,b} and {b,a} hit the same entry. */
export function stableKey(value: unknown): string {
  return JSON.stringify(value, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]]))
      : v,
  );
}
