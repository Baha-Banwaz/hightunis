"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Plus, X } from "lucide-react";
import type { EditorDoc, EditorField, Faq, FrStatus } from "@/lib/i18n/french-editor";
import type { Entity } from "@/lib/i18n/translate";

// The French text of one stay, guide, estate or service, each field beside
// its English. Saving marks it "reviewed": the translation job never changes
// it again (if the English changes, it is marked Stale for another look).
// "Translate again" hands it back to the job.

const LABEL = "text-[10px] font-bold uppercase tracking-[2px] text-black/60";
const FIELD = "w-full bg-white border border-black/20 px-3 py-2 text-sm font-medium";
const ENGLISH = "w-full bg-black/[0.04] border border-black/10 px-3 py-2 text-sm text-black/70 whitespace-pre-wrap";

/** The form's text for a field: lists one item a line, paragraphs a blank line apart. */
function toText(field: EditorField, value: EditorField["value"]): string {
  if (value === null) return "";
  if (typeof value === "string") return value;
  if (field.kind === "faqs") return "";
  return (value as string[]).join(field.kind === "paragraphs" ? "\n\n" : "\n");
}

function fromText(field: EditorField, text: string): string | string[] {
  if (field.kind === "paragraphs") return text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (field.kind === "list") return text.split("\n").map((l) => l.trim()).filter(Boolean);
  return text;
}

const asFaqs = (v: EditorField["value"]): Faq[] => (Array.isArray(v) && v.every((x) => typeof x === "object") ? (v as Faq[]) : []);

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/** The row's French state, as a short chip for the lists. */
export function FrenchChip({
  status,
  onClick,
  expanded,
  label,
}: {
  status: FrStatus | null | undefined;
  onClick: () => void;
  expanded?: boolean;
  label?: string;
}) {
  const text = status === "reviewed" ? "FR: reviewed" : status === "stale" ? "FR: stale" : status === "machine" ? "FR: machine" : "FR: none";
  const style =
    status === "stale"
      ? "text-amber-900 border-amber-500"
      : status === "reviewed"
        ? "text-green-900 border-green-700"
        : status === "machine"
          ? "text-black border-black"
          : "text-black/40 border-black/20";
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-label={label ? `${label}: French text, ${text.slice(4)}` : undefined}
      onClick={onClick}
      className={`text-[10px] font-bold uppercase tracking-[2px] border-b ${style} hover:opacity-60 whitespace-nowrap`}
    >
      {text}
    </button>
  );
}

function StatusLine({ doc }: { doc: EditorDoc }) {
  const source = doc.descriptionSource === "nuitee" ? " The description is Nuitee's own French." : "";
  const [tone, text] =
    doc.status === "stale"
      ? (["warn", "Stale: the English changed after this French was reviewed. Check it against the English, then save."] as const)
      : doc.status === "reviewed"
        ? doc.englishChanged
          ? (["warn", "Reviewed, but the English has changed since: the next translation run marks it Stale. Check it and save again."] as const)
          : (["ok", `Reviewed ${when(doc.translatedAt)}. Translation runs leave it as it is.${source}`] as const)
        : doc.status === "machine"
          ? doc.englishChanged
            ? (["warn", "Machine translation, but the English has changed since: the next run translates it again, unless you save it here."] as const)
            : (["info", `Machine translation from ${when(doc.translatedAt)}.${source} Saving here marks it reviewed.`] as const)
          : (["info", "Not translated yet. Press \"Translate to French\" on this page, or write the French here."] as const);
  const style = tone === "warn" ? "bg-amber-100 text-amber-900" : tone === "ok" ? "bg-green-100 text-green-900" : "bg-black/5 text-black/70";
  return <p className={`text-xs font-bold px-3 py-2 ${style}`}>{text}</p>;
}

function Counter({ field, text }: { field: EditorField; text: string }) {
  if (field.kind === "list" || field.kind === "paragraphs") {
    const items = fromText(field, text) as string[];
    const want = field.sameLength && Array.isArray(field.english) ? field.english.length : null;
    const off = want !== null && items.length > 0 && items.length !== want;
    const long = items.some((i) => i.length > field.max);
    return (
      <span className={`text-[11px] font-semibold ${off || long ? "text-amber-700" : "text-black/40"}`}>
        {`${items.length} ${field.kind === "paragraphs" ? "paragraphs" : "lines"}` +
          (want !== null ? ` of ${want}` : "") +
          (long ? `, one is over ${field.max} characters` : "")}
      </span>
    );
  }
  const n = text.trim().length;
  const meta = field.key.includes("description") && field.max <= 320;
  const warn = n > field.max || (meta && n > 0 && (n < 140 || n > 160));
  return (
    <span className={`text-[11px] font-semibold ${warn ? "text-amber-700" : "text-black/40"}`}>
      {n ? `${n} / ${field.max} characters${meta ? ", aim for 140 to 160" : ""}` : field.placeholder ? `Generated: ${field.placeholder.length} characters` : ""}
    </span>
  );
}

function FaqsField({ field, faqs, onChange }: { field: EditorField; faqs: Faq[]; onChange: (faqs: Faq[]) => void }) {
  const english = asFaqs(field.english);
  const rows = Math.max(faqs.length, 1);
  const set = (i: number, part: keyof Faq, value: string) => {
    const next = Array.from({ length: Math.max(faqs.length, i + 1) }, (_, j) => faqs[j] ?? { q: "", a: "" });
    next[i] = { ...next[i]!, [part]: value };
    onChange(next);
  };
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className={`${LABEL} mb-1`}>{field.label}</legend>
      {english.length > faqs.length && (
        <p className="text-[11px] font-semibold text-black/50">{`The English has ${english.length} questions.`}</p>
      )}
      {Array.from({ length: rows }, (_, i) => {
        const f = faqs[i] ?? { q: "", a: "" };
        const en = english[i];
        return (
          <div key={i} className="grid md:grid-cols-2 gap-3 items-start">
            <div className={ENGLISH}>{en ? `${en.q}\n${en.a}` : "–"}</div>
            <div className="flex gap-2 items-start">
              <div className="flex flex-col gap-1 flex-1">
                <input
                  aria-label={`French question ${i + 1}`}
                  placeholder="Question"
                  value={f.q}
                  maxLength={300}
                  onChange={(e) => set(i, "q", e.target.value)}
                  className={`${FIELD} font-semibold`}
                />
                <textarea
                  aria-label={`French answer ${i + 1}`}
                  placeholder="Réponse"
                  value={f.a}
                  maxLength={field.max}
                  rows={2}
                  onChange={(e) => set(i, "a", e.target.value)}
                  className={FIELD}
                />
              </div>
              <button
                type="button"
                aria-label={`Remove French question ${i + 1}`}
                onClick={() => onChange(faqs.filter((_, j) => j !== i))}
                className="p-2 hover:bg-black/5"
              >
                <X size={14} aria-hidden />
              </button>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        disabled={faqs.length >= (field.maxItems ?? 30)}
        onClick={() => onChange([...(faqs.length ? faqs : [{ q: "", a: "" }]), { q: "", a: "" }])}
        className="self-start inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[2px] border-b border-black/20 hover:opacity-60 disabled:opacity-30"
      >
        <Plus size={12} aria-hidden />
        Add a question
      </button>
    </fieldset>
  );
}

function Field({ field, text, onChange }: { field: EditorField; text: string; onChange: (text: string) => void }) {
  const englishText = toText(field, field.english);
  const rows = field.kind === "markdown" ? 16 : field.kind === "paragraphs" || field.kind === "list" ? 8 : field.kind === "text" ? 3 : 1;
  return (
    <div className="flex flex-col gap-1">
      <span className={LABEL}>{field.label}</span>
      {field.hint && <span className="text-[11px] font-medium text-black/50">{field.hint}</span>}
      <div className="grid md:grid-cols-2 gap-3 items-start">
        <div>
          <span className="sr-only">{`English ${field.label}`}</span>
          <div
            className={`${ENGLISH} ${rows > 1 ? "overflow-y-auto" : ""} ${field.kind === "markdown" ? "font-mono text-xs" : ""}`}
            style={rows > 1 ? { maxHeight: `${Math.max(rows, 3) * 1.6}rem` } : undefined}
          >
            {englishText || (field.placeholder ? "(none: generated)" : "–")}
          </div>
        </div>
        <label className="flex flex-col gap-1">
          <span className="sr-only">{`French ${field.label}`}</span>
          {rows === 1 ? (
            <input value={text} maxLength={field.max} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} className={`${FIELD} font-semibold`} />
          ) : (
            <textarea
              value={text}
              rows={rows}
              placeholder={field.placeholder}
              onChange={(e) => onChange(e.target.value)}
              className={`${FIELD} resize-y ${field.kind === "markdown" ? "font-mono text-xs leading-relaxed" : ""}`}
            />
          )}
          <Counter field={field} text={text} />
        </label>
      </div>
    </div>
  );
}

export default function FrenchEditor({
  entity,
  itemKey,
  onClose,
  onSaved,
}: {
  entity: Entity;
  /** The id of a stay, estate or service; the slug of a guide. */
  itemKey: string;
  onClose: () => void;
  /** After a save or "Translate again", with the row's new status. */
  onSaved?: (status: FrStatus | null) => void;
}) {
  const [doc, setDoc] = useState<EditorDoc | null>(null);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [faqs, setFaqs] = useState<Record<string, Faq[]>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const show = (d: EditorDoc) => {
    setDoc(d);
    setTexts(Object.fromEntries(d.fields.filter((f) => f.kind !== "faqs").map((f) => [f.key, toText(f, f.value)])));
    setFaqs(Object.fromEntries(d.fields.filter((f) => f.kind === "faqs").map((f) => [f.key, asFaqs(f.value)])));
  };

  useEffect(() => {
    let live = true;
    fetch(`/api/admin/french?entity=${entity}&key=${encodeURIComponent(itemKey)}`, { cache: "no-store" })
      .then(async (res) => ({ res, body: await res.json().catch(() => null) }))
      .then(({ res, body }) => {
        if (!live) return;
        if (!res.ok || !body?.doc) setError(body?.error ?? "Could not load the French text.");
        else show(body.doc);
      })
      .catch(() => live && setError("Could not load the French text."));
    return () => {
      live = false;
    };
  }, [entity, itemKey]);

  const send = async (payload: object, done: string) => {
    setBusy(true);
    setError("");
    setMessage("");
    const res = await fetch("/api/admin/french", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok || !body?.doc) {
      setError(body?.error ?? "Could not save. Please try again.");
      return;
    }
    show(body.doc);
    setMessage(done);
    onSaved?.(body.doc.status);
  };

  const save = () => {
    if (!doc) return;
    const french: Record<string, unknown> = {};
    for (const f of doc.fields) {
      french[f.key] = f.kind === "faqs" ? (faqs[f.key] ?? []).map((x) => ({ q: x.q, a: x.a })) : fromText(f, texts[f.key] ?? "");
    }
    void send({ entity, key: itemKey, french }, "Saved as reviewed. The French page is updated.");
  };

  const retranslate = () => {
    if (!confirm("Translate this again? The next translation run (the button on this page, or tonight's) replaces this French with a new translation.")) return;
    void send({ entity, key: itemKey, retranslate: true }, "The next translation run will translate it again.");
  };

  const halfFaq = Object.values(faqs).some((list) => list.some((f) => !f.q.trim() !== !f.a.trim()));

  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      {error && (
        <p role="alert" className="text-sm font-bold text-red-700">
          {error}
        </p>
      )}
      {!doc ? (
        !error && <p className="text-sm font-bold uppercase tracking-widest text-black/30 animate-pulse">Loading the French text...</p>
      ) : (
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <StatusLine doc={doc} />
          <p className="text-xs text-black/60 font-medium">
            {`${doc.note} English on the left, French on the right. Use only facts that are in the English. `}
            {doc.pagePath && (
              <a href={doc.pagePath} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                Open the French page
                <ExternalLink size={11} aria-hidden />
              </a>
            )}
          </p>
          {doc.fields.map((f, i) => {
            // A section's heading above its first field.
            const heading = f.section && f.section !== doc.fields[i - 1]?.section ? f.section : null;
            return (
              <div key={f.key} className="flex flex-col gap-3">
                {heading && <h3 className="text-xs font-black uppercase tracking-[3px] text-black border-b border-black/10 pb-1 mt-2">{heading}</h3>}
                {f.kind === "faqs" ? (
                  <FaqsField field={f} faqs={faqs[f.key] ?? []} onChange={(list) => setFaqs((all) => ({ ...all, [f.key]: list }))} />
                ) : (
                  <Field field={f} text={texts[f.key] ?? ""} onChange={(t) => setTexts((all) => ({ ...all, [f.key]: t }))} />
                )}
              </div>
            );
          })}
          {halfFaq && <p className="text-[11px] font-semibold text-amber-700">Every question needs an answer.</p>}
          {message && (
            <p role="status" className="text-sm font-bold text-green-800">
              {message}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={busy || halfFaq}
              className="bg-black text-white px-5 py-2 text-[10px] font-bold uppercase tracking-[2px] disabled:opacity-40"
            >
              {busy ? "Saving..." : "Save as reviewed"}
            </button>
            <button
              type="button"
              disabled={busy || doc.status === null}
              onClick={retranslate}
              className="border border-black/20 px-5 py-2 text-[10px] font-bold uppercase tracking-[2px] disabled:opacity-30"
            >
              Translate again
            </button>
            <button type="button" onClick={onClose} className="px-3 py-2 text-[10px] font-bold uppercase tracking-[2px] text-black/60">
              Close
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** The editor in a dialog, for the pages whose rows open in one (guides, estates, services). */
export function FrenchDialog({
  entity,
  itemKey,
  title,
  onClose,
  onSaved,
}: {
  entity: Entity;
  itemKey: string;
  title: string;
  onClose: () => void;
  onSaved?: (status: FrStatus | null) => void;
}) {
  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-start justify-center pt-8 overflow-y-auto">
      <div role="dialog" aria-modal="true" aria-labelledby="french-editor-title" className="bg-white w-full max-w-6xl mx-4 mb-8 shadow-2xl">
        <div className="flex items-center justify-between px-8 py-6 border-b border-black/20">
          <h2 id="french-editor-title" className="text-xl font-black uppercase tracking-tighter">
            {`French: ${title}`}
          </h2>
          <button onClick={onClose} aria-label="Close" className="text-black/40 hover:text-black">
            <X size={20} />
          </button>
        </div>
        <div className="px-8 py-6">
          <FrenchEditor entity={entity} itemKey={itemKey} onClose={onClose} onSaved={onSaved} />
        </div>
      </div>
    </div>
  );
}
