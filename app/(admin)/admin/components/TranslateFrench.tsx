"use client";

import { useRef, useState } from "react";
import { Languages, Square } from "lucide-react";

// "Translate to French" (Admin > Stays and Admin > Guides): calls
// /api/admin/translate-fr until nothing is left. Each call translates for
// about two and a half minutes and says how many rows are left; a row that
// fails is skipped for the rest of this press and listed, and the next press
// (or the nightly job) tries it again.

type Kind = "guide" | "hotel" | "estate" | "service";

type RunAnswer = {
  done: { id: string; label: string; description?: "nuitee" | "claude" | null; dropped?: string[] }[];
  failed: { id: string; label: string; reason: string }[];
  changed: string[];
  staled: string[];
  left: number;
  tokens: { input: number; output: number };
  error?: string;
};

type Progress = {
  running: boolean;
  done: RunAnswer["done"];
  failed: RunAnswer["failed"];
  staled: string[];
  changed: string[];
  left: number | null;
  tokens: { input: number; output: number };
  error: string | null;
  stopped: boolean;
};

/** Sonnet 5.5's price per million tokens, input and output, in US dollars. */
const PRICE = { input: 2, output: 10 };
/** Calls in one press, at most: about 2 hours of translating. */
const MAX_CALLS = 50;

export default function TranslateFrench({ kinds, what }: { kinds: Kind[]; what: string }) {
  const [p, setP] = useState<Progress | null>(null);
  const stop = useRef(false);

  const run = async () => {
    stop.current = false;
    const state: Progress = { running: true, done: [], failed: [], staled: [], changed: [], left: null, tokens: { input: 0, output: 0 }, error: null, stopped: false };
    setP({ ...state });
    const skip: string[] = [];
    for (let call = 0; call < MAX_CALLS && !stop.current; call++) {
      const res = await fetch("/api/admin/translate-fr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kinds, skip }),
      }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as RunAnswer | null;
      if (!res?.ok || !body) {
        state.error = body?.error ?? "The translation stopped (no answer from the server). Press the button again to go on.";
        break;
      }
      state.done.push(...body.done);
      state.failed.push(...body.failed);
      state.changed.push(...body.changed);
      for (const s of body.staled) if (!state.staled.includes(s)) state.staled.push(s);
      state.tokens = { input: state.tokens.input + body.tokens.input, output: state.tokens.output + body.tokens.output };
      state.left = body.left;
      skip.push(...body.failed.map((f) => f.id));
      setP({ ...state });
      // Done, or nothing moved (every row left was skipped or kept).
      if (body.left === 0 || (!body.done.length && !body.failed.length && !body.changed.length)) break;
    }
    state.running = false;
    state.stopped = stop.current;
    setP({ ...state });
  };

  const nuitee = p?.done.filter((d) => d.description === "nuitee").length ?? 0;
  const cost = p ? (p.tokens.input * PRICE.input + p.tokens.output * PRICE.output) / 1_000_000 : 0;

  return (
    <div className="bg-white border border-black/20 p-6 mb-8 text-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <p className="text-black/60 font-medium max-w-2xl">
          {`French: translates the ${what} that are new or changed since their last translation, with Claude.` +
            (kinds.includes("hotel") ? " A stay's description comes from Nuitee in French when Nuitee has one." : "") +
            " French you marked reviewed is never overwritten. The nightly job does the same for anything new."}
        </p>
        {p?.running ? (
          <button
            type="button"
            onClick={() => {
              stop.current = true;
            }}
            className="flex items-center justify-center gap-2 border border-black px-6 py-3 text-xs font-bold uppercase tracking-[2px] hover:bg-black/5 transition-colors shrink-0"
          >
            <Square size={14} aria-hidden />
            Stop after this round
          </button>
        ) : (
          <button
            type="button"
            onClick={run}
            className="flex items-center justify-center gap-2 border border-black px-6 py-3 text-xs font-bold uppercase tracking-[2px] hover:bg-black hover:text-white transition-colors shrink-0"
          >
            <Languages size={16} aria-hidden />
            Translate to French
          </button>
        )}
      </div>

      {p && (
        <div role="status" className="mt-4 border-t border-black/10 pt-4 space-y-1">
          <p className="font-bold uppercase tracking-widest text-xs">
            {p.running ? "Translating, a few minutes per round…" : p.stopped ? "Stopped" : p.error ? "Stopped with an error" : "Translation finished"}
          </p>
          <p>
            {`${p.done.length} translated` +
              (nuitee ? ` (${nuitee} descriptions from Nuitee in French)` : "") +
              (p.left !== null ? `, ${p.left} left` : "") +
              "."}
          </p>
          {p.done.some((d) => d.dropped?.length) && (
            <p className="text-amber-800">
              {`SEO override left out (it didn't pass the checks, so the French template is used): ${p.done
                .filter((d) => d.dropped?.length)
                .map((d) => `${d.label} (${d.dropped!.join(", ")})`)
                .join("; ")}.`}
            </p>
          )}
          {p.staled.length > 0 && (
            <p className="text-amber-800">{`Reviewed French whose English changed, now marked stale for you to check: ${p.staled.join(", ")}.`}</p>
          )}
          {p.changed.length > 0 && <p>{`Marked reviewed while translating, so kept as is: ${p.changed.join(", ")}.`}</p>}
          {p.failed.length > 0 && (
            <div className="text-red-700">
              <p>{`Not translated (tried again next time): ${p.failed.length}`}</p>
              <ul className="list-disc pl-5">
                {p.failed.map((f) => (
                  <li key={f.id}>{`${f.label}: ${f.reason}`}</li>
                ))}
              </ul>
            </div>
          )}
          {p.error && <p className="text-red-700">{p.error}</p>}
          {(p.tokens.input > 0 || p.tokens.output > 0) && (
            <p className="text-black/40">{`Claude: ${p.tokens.input.toLocaleString("en-GB")} tokens in, ${p.tokens.output.toLocaleString("en-GB")} out, about $${cost.toFixed(2)}.`}</p>
          )}
        </div>
      )}
    </div>
  );
}
