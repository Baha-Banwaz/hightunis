"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Pencil, Plus, Trash2, X } from "lucide-react";
import TranslateFrench from "../../components/TranslateFrench";
import { FrenchChip, FrenchDialog } from "../../components/FrenchEditor";
import type { FrStatus } from "@/lib/i18n/french-editor";

// Admin > Guides: the pages under /guides. Each guide is saved as a whole;
// the page and IndexNow are refreshed on every save. Its French text
// (/fr/guides) opens from the French column.

type Faq = { q: string; a: string };
type Guide = {
  slug: string;
  title: string;
  heading: string;
  meta_description: string;
  body: string;
  faqs: Faq[];
  published_at: string;
  updated_at: string;
  /** The French text's state (supabase-phase15-french.sql). */
  fr_status?: FrStatus | null;
};
type Form = Pick<Guide, "slug" | "title" | "heading" | "meta_description" | "body" | "faqs">;

const LABEL = "text-[10px] font-bold uppercase tracking-[3px] text-black/50 mb-2 block";
const INPUT = "w-full border-2 border-black/20 px-4 py-3 text-sm font-semibold outline-none focus:border-black transition-colors";

// The same limits as the server (lib/validation.ts) and the table.
const TITLE_MAX = 200;
const META_MAX = 320;
const BODY_MAX = 60000;
const FAQ_MAX = 30;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function AdminGuides() {
  const router = useRouter();
  const [guides, setGuides] = useState<Guide[]>([]);
  const [ready, setReady] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  // The guide whose French is open.
  const [french, setFrench] = useState<Guide | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/guides");
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) setNotice(data.error ?? "Could not load the guides.");
      else {
        setGuides(data.guides ?? []);
        setReady(Boolean(data.ready));
        setNotice(data.ready ? null : data.message);
      }
    } catch (e) {
      console.error(e);
      setNotice("Could not load the guides.");
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    // The fetch's state updates happen after it resolves, not during the effect.
    void Promise.resolve().then(() => load());
  }, [load]);

  const open = (g: Guide) => {
    setForm({ slug: g.slug, title: g.title, heading: g.heading, meta_description: g.meta_description, body: g.body, faqs: g.faqs.map((f) => ({ ...f })) });
    setError(null);
  };

  const setFaq = (i: number, patch: Partial<Faq>) =>
    setForm((f) => f && { ...f, faqs: f.faqs.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  const save = async () => {
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/guides", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "Could not save the guide.");
      else {
        setGuides((all) => all.map((g) => (g.slug === data.guide.slug ? data.guide : g)));
        setSaved(form.slug);
        setForm(null);
      }
    } catch {
      setError("Could not save the guide.");
    }
    setSaving(false);
  };

  return (
    <div>
      <div className="mb-10">
        <h1 className="text-4xl font-black tracking-tighter uppercase text-black">Guides</h1>
        <p className="text-sm text-black/40 font-semibold mt-1">
          The pages under{" "}
          <a href="/guides" target="_blank" rel="noopener noreferrer" className="underline">
            /guides
          </a>
          . A save updates the page and tells search engines.
        </p>
      </div>

      <TranslateFrench kinds={["guide"]} what="guides" />

      {notice && <p className="mb-6 border-2 border-amber-400 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">{notice}</p>}

      {loading ? (
        <div className="text-sm font-bold uppercase tracking-widest text-black/30 animate-pulse">Loading...</div>
      ) : (
        <div className="bg-white border border-black/20 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-black/20 text-[10px] font-bold uppercase tracking-[2px] text-black/40">
                <th className="px-6 py-4">Guide</th>
                <th className="px-6 py-4">French</th>
                <th className="px-6 py-4">FAQs</th>
                <th className="px-6 py-4">Last edit</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {guides.map((g) => (
                <tr key={g.slug} className="border-b border-black/5">
                  <td className="px-6 py-4">
                    <div className="text-sm font-bold text-black">{g.heading}</div>
                    <div className="text-xs text-black/50 mt-1">/guides/{g.slug}</div>
                    {saved === g.slug && <div className="text-xs font-bold text-green-700 mt-1">Saved. The page is updated.</div>}
                  </td>
                  <td className="px-6 py-4">
                    {ready && <FrenchChip status={g.fr_status} label={g.heading} onClick={() => setFrench(g)} />}
                  </td>
                  <td className="px-6 py-4 text-sm text-black/60">{g.faqs.length}</td>
                  <td className="px-6 py-4 text-sm text-black/60 whitespace-nowrap">{when(g.updated_at)}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <a
                        href={`/guides/${g.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${g.heading}`}
                        className="w-8 h-8 flex items-center justify-center bg-black/5 hover:bg-black/10 text-black/60 transition-colors"
                      >
                        <ArrowUpRight size={14} />
                      </a>
                      <button
                        onClick={() => open(g)}
                        disabled={!ready}
                        aria-label={`Edit ${g.heading}`}
                        className="w-8 h-8 flex items-center justify-center bg-black/5 hover:bg-black/10 text-black/60 transition-colors disabled:opacity-30"
                      >
                        <Pencil size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {french && (
        <FrenchDialog
          entity="guide"
          itemKey={french.slug}
          title={french.heading}
          onClose={() => setFrench(null)}
          onSaved={(fr_status) => setGuides((all) => all.map((g) => (g.slug === french.slug ? { ...g, fr_status } : g)))}
        />
      )}

      {form && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-start justify-center pt-8 overflow-y-auto">
          <div role="dialog" aria-modal="true" aria-labelledby="guide-form-title" className="bg-white w-full max-w-4xl mx-4 mb-8 shadow-2xl">
            <div className="flex items-center justify-between px-8 py-6 border-b border-black/20">
              <h2 id="guide-form-title" className="text-xl font-black uppercase tracking-tighter">
                Edit /guides/{form.slug}
              </h2>
              <button onClick={() => setForm(null)} aria-label="Close" className="text-black/40 hover:text-black">
                <X size={20} />
              </button>
            </div>
            <div className="px-8 py-6 flex flex-col gap-6">
              <Text
                label="Page title (browser tab and search results)"
                value={form.title}
                max={TITLE_MAX}
                onChange={(title) => setForm({ ...form, title })}
              />
              <Text
                label="Meta description (search results and link previews; Google shows about 155 characters)"
                value={form.meta_description}
                max={META_MAX}
                rows={3}
                onChange={(meta_description) => setForm({ ...form, meta_description })}
              />
              <Text label="Heading (the big title on the page)" value={form.heading} max={TITLE_MAX} onChange={(heading) => setForm({ ...form, heading })} />
              <Text
                label="The guide"
                hint={'"## " starts a section, "**Where to stay**" alone on a line a sub-heading, "- " a list item, "| a | b |" lines a table, **bold**, [text](https://www.hightunis.com/listings/...) a link. Leave a blank line between blocks.'}
                value={form.body}
                max={BODY_MAX}
                rows={24}
                mono
                onChange={(body) => setForm({ ...form, body })}
              />
              <div>
                <span className={LABEL}>FAQs (plain text, shown on the page and in search results)</span>
                <div className="flex flex-col gap-4">
                  {form.faqs.map((f, i) => (
                    <div key={i} className="border border-black/15 p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-black/50">Question {i + 1}</span>
                        <button
                          onClick={() => setForm({ ...form, faqs: form.faqs.filter((_, j) => j !== i) })}
                          aria-label={`Remove question ${i + 1}`}
                          className="w-7 h-7 flex items-center justify-center bg-red-50 hover:bg-red-100 text-red-500 transition-colors"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <input aria-label={`Question ${i + 1}`} value={f.q} onChange={(e) => setFaq(i, { q: e.target.value })} className={INPUT} />
                      <textarea aria-label={`Answer ${i + 1}`} value={f.a} onChange={(e) => setFaq(i, { a: e.target.value })} rows={3} className={`${INPUT} resize-y`} />
                    </div>
                  ))}
                  {form.faqs.length < FAQ_MAX && (
                    <button
                      onClick={() => setForm({ ...form, faqs: [...form.faqs, { q: "", a: "" }] })}
                      className="self-start flex items-center gap-2 border-2 border-black px-4 py-2 text-xs font-bold uppercase tracking-[2px] hover:bg-black hover:text-white transition-colors"
                    >
                      <Plus size={14} /> Add a question
                    </button>
                  )}
                </div>
              </div>
            </div>
            {error && <p role="alert" className="mx-8 mb-2 text-sm font-bold text-red-600">{error}</p>}
            <div className="flex justify-end gap-3 px-8 py-6 border-t border-black/20">
              <button onClick={() => setForm(null)} className="px-6 py-3 text-xs font-bold uppercase tracking-[2px] text-black/40 hover:text-black transition-colors">
                Cancel
              </button>
              <button
                onClick={save}
                disabled={saving || !form.title.trim() || !form.heading.trim() || !form.meta_description.trim() || !form.body.trim()}
                className="bg-black text-white px-8 py-3 text-xs font-bold uppercase tracking-[2px] hover:bg-black/80 transition-colors disabled:opacity-40"
              >
                {saving ? "Saving..." : "Save and publish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Text({
  label,
  hint,
  value,
  max,
  rows,
  mono,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  max: number;
  rows?: number;
  mono?: boolean;
  onChange: (v: string) => void;
}) {
  const over = value.length > max;
  const counter = (
    <span className={`text-[10px] font-bold ${over ? "text-red-600" : "text-black/40"}`}>
      {value.length.toLocaleString("en-GB")} / {max.toLocaleString("en-GB")}
    </span>
  );
  return (
    <label className="block">
      <span className="flex items-end justify-between gap-4">
        <span className={LABEL}>{label}</span>
        {counter}
      </span>
      {hint && <span className="block text-xs text-black/50 mb-2 leading-relaxed">{hint}</span>}
      {rows ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          className={`${INPUT} resize-y ${mono ? "font-mono text-xs leading-relaxed font-normal" : ""}`}
        />
      ) : (
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} />
      )}
    </label>
  );
}
