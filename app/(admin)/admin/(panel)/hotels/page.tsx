"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ExternalLink, Plus, RefreshCw, Star, X } from "lucide-react";
import { DESTINATION_SEED } from "@/lib/planner/destinations-seed";
import { placeLine } from "@/lib/hotels/place";
import { GOVERNORATES, governorateName } from "@/lib/hotels/governorates";
import TranslateFrench from "../../components/TranslateFrench";
import FrenchEditor, { FrenchChip } from "../../components/FrenchEditor";
import type { FrStatus } from "@/lib/i18n/french-editor";

const placeName = (slug: string | null) => DESTINATION_SEED.find((d) => d.slug === slug)?.name ?? slug ?? "";
const oneDecimal = (v: number | string | null) => (v === null || v === "" || Number.isNaN(Number(v)) ? "–" : Number(v).toFixed(1));

// The stays from Nuitee (hotels, dars, villas). The list itself is automatic
// (the daily sync keeps Tunisia's best-rated stays); here the admin picks
// which are featured on the homepage, in what order, hides any they don't
// want on the site, corrects a governorate the sync got wrong, and writes a
// stay's SEO texts and its guide ("The HighTunis guide" on its page), and
// checks or corrects its French text.

type Kind = "hotel" | "dar" | "home";
const KIND_NAMES: Record<Kind, string> = { hotel: "Hotel", dar: "Dar", home: "Villa" };
const PAGE_SIZE = 50;

interface Hotel {
  id: string;
  liteapi_id: string;
  slug: string;
  name: string;
  kind: Kind;
  city: string | null;
  /** The one the site uses: the override, else the sync's. */
  governorate: string | null;
  governorate_auto: string | null;
  governorate_override: string | null;
  destination_slug: string | null;
  stars: number | string | null;
  rating: number | string | null;
  review_count: number | null;
  photo: string | null;
  in_feed: boolean;
  featured: boolean;
  featured_order: number | null;
  hidden: boolean;
  /** The admin's own page title and meta description; null: generated. */
  seo_title: string | null;
  seo_description: string | null;
  /** What the page generates, shown when the fields are empty. */
  auto_title: string;
  auto_description: string;
  /** "The HighTunis guide"; absent until supabase-phase13-stay-guides.sql has run. */
  guide_best_for?: string | null;
  guide_body?: string | null;
  guide_good_to_know?: string[] | null;
  guide_faqs?: GuideFaq[] | null;
  /** The French text's state; absent until supabase-phase15-french.sql has run. */
  fr_status?: FrStatus | null;
}

interface GuideFaq {
  q: string;
  a: string;
}

interface LiteapiMode {
  key: "sandbox" | "live" | "unknown" | "missing";
  lastResponseSandbox: boolean | null;
}

interface SyncResult {
  inFeed: number;
  added: string[];
  dropped: string[];
  detailsFetched: number;
  detailsFailed: string[];
  detailsWaiting?: number;
  byKind?: Record<Kind, number>;
  guides?: { filled: string[]; missing: string[]; skipped?: string };
}

function when(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Whether guests see live rates or LiteAPI's sandbox (test) rates. */
function KeyMode({ mode }: { mode: LiteapiMode }) {
  const sandbox = mode.key === "sandbox" || mode.lastResponseSandbox === true;
  const live = !sandbox && (mode.key === "live" || mode.lastResponseSandbox === false);
  const text =
    mode.key === "missing"
      ? "Prices are off: LITEAPI_KEY is not set on this deployment."
      : sandbox
        ? "Prices come from a SANDBOX LiteAPI key: guests see test rates and bookings aren't real. Set the live key (it starts with prod_) on Vercel for Production, then redeploy."
        : live
          ? "Prices: live LiteAPI key."
          : "Prices: LiteAPI key type unknown (no answer from LiteAPI yet).";
  return (
    <p
      role="status"
      className={`text-xs font-bold mt-3 px-3 py-2 inline-block ${
        live ? "bg-green-100 text-green-900" : "bg-amber-100 text-amber-900"
      }`}
    >
      {text}
    </p>
  );
}

/** Search engines show about 65 characters of a title and 160 of a description. */
const TITLE_GOOD = 65;
const DESCRIPTION_GOOD: [number, number] = [140, 160];

/**
 * A stay's own page title and meta description. Empty fields mean the
 * generated ones (shown greyed), which come from Nuitee's data.
 */
function SeoEditor({
  hotel,
  busy,
  onSave,
  onClose,
}: {
  hotel: Hotel;
  busy: boolean;
  onSave: (title: string, description: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(hotel.seo_title ?? "");
  const [description, setDescription] = useState(hotel.seo_description ?? "");
  const t = title.trim().length;
  const d = description.trim().length;
  const titleShown = t ? (/hightunis/i.test(title) ? t : t + " | HighTunis".length) : 0;
  return (
    <form
      className="flex flex-col gap-4 max-w-3xl"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(title, description);
      }}
    >
      <p className="text-xs text-black/60 font-medium">
        Leave a field empty to use the generated text, shown in grey. &quot;| HighTunis&quot; is added to a title
        that lacks it. Use only facts that are true of the stay.
      </p>
      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-bold uppercase tracking-[2px] text-black/60">Page title</span>
        <input
          value={title}
          maxLength={120}
          placeholder={hotel.auto_title}
          onChange={(e) => setTitle(e.target.value)}
          className="bg-white border border-black/20 px-3 py-2 text-sm font-semibold"
        />
        <span className={`text-[11px] font-semibold ${titleShown > TITLE_GOOD ? "text-amber-700" : "text-black/40"}`}>
          {t ? `${titleShown} characters as shown, aim for ${TITLE_GOOD} or fewer` : `Generated: ${hotel.auto_title.length} characters`}
        </span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-bold uppercase tracking-[2px] text-black/60">Meta description</span>
        <textarea
          value={description}
          maxLength={320}
          rows={3}
          placeholder={hotel.auto_description}
          onChange={(e) => setDescription(e.target.value)}
          className="bg-white border border-black/20 px-3 py-2 text-sm font-medium"
        />
        <span
          className={`text-[11px] font-semibold ${
            d && (d < DESCRIPTION_GOOD[0] || d > DESCRIPTION_GOOD[1]) ? "text-amber-700" : "text-black/40"
          }`}
        >
          {d
            ? `${d} characters, aim for ${DESCRIPTION_GOOD[0]} to ${DESCRIPTION_GOOD[1]}`
            : `Generated: ${hotel.auto_description.length} characters`}
        </span>
      </label>
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={busy}
          className="bg-black text-white px-5 py-2 text-[10px] font-bold uppercase tracking-[2px] disabled:opacity-40"
        >
          Save
        </button>
        <button
          type="button"
          disabled={busy || (!hotel.seo_title && !hotel.seo_description)}
          onClick={() => onSave("", "")}
          className="border border-black/20 px-5 py-2 text-[10px] font-bold uppercase tracking-[2px] disabled:opacity-30"
        >
          Use generated
        </button>
        <button type="button" onClick={onClose} className="px-3 py-2 text-[10px] font-bold uppercase tracking-[2px] text-black/60">
          Cancel
        </button>
      </div>
    </form>
  );
}

const FIELD_LABEL = "text-[10px] font-bold uppercase tracking-[2px] text-black/60";
const FIELD = "bg-white border border-black/20 px-3 py-2 text-sm font-medium";

/**
 * A stay's guide, shown on its page as "The HighTunis guide" in place of
 * the partner's "About the hotel" text. Empty text: no guide, the page shows
 * the partner's text again.
 */
function GuideEditor({
  hotel,
  available,
  busy,
  onSave,
  onClose,
}: {
  hotel: Hotel;
  available: boolean;
  busy: boolean;
  onSave: (guide: { bestFor: string; body: string; goodToKnow: string[]; faqs: GuideFaq[] }) => void;
  onClose: () => void;
}) {
  const [bestFor, setBestFor] = useState(hotel.guide_best_for ?? "");
  const [body, setBody] = useState(hotel.guide_body ?? "");
  const [goodToKnow, setGoodToKnow] = useState((hotel.guide_good_to_know ?? []).join("\n"));
  const [faqs, setFaqs] = useState<GuideFaq[]>(hotel.guide_faqs?.length ? hotel.guide_faqs : [{ q: "", a: "" }]);
  const setFaq = (i: number, part: keyof GuideFaq, value: string) =>
    setFaqs((list) => list.map((f, j) => (j === i ? { ...f, [part]: value } : f)));
  const halfFaq = faqs.some((f) => !f.q.trim() !== !f.a.trim());

  if (!available) {
    return (
      <p className="text-sm font-semibold text-amber-900">
        Guides need the new database columns: run supabase-phase13-stay-guides.sql in Supabase, then reload this page.
      </p>
    );
  }
  return (
    <form
      className="flex flex-col gap-4 max-w-3xl"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ bestFor, body, goodToKnow: goodToKnow.split("\n"), faqs });
      }}
    >
      <p className="text-xs text-black/60 font-medium">
        Shown on the stay&apos;s page as &quot;The HighTunis guide&quot;, in place of the partner&apos;s description, and
        the questions are given to search engines as FAQs. With no text, the page shows the partner&apos;s description
        again. Use only facts that are true of the stay.
      </p>
      <label className="flex flex-col gap-1">
        <span className={FIELD_LABEL}>Best for</span>
        <input value={bestFor} maxLength={400} onChange={(e) => setBestFor(e.target.value)} className={FIELD} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={FIELD_LABEL}>Text</span>
        <textarea value={body} maxLength={20000} rows={12} onChange={(e) => setBody(e.target.value)} className={FIELD} />
        <span className="text-[11px] font-semibold text-black/40">
          A blank line starts a new paragraph. Start lines with &quot;- &quot; for a list. **bold**, [link text](https://...).
        </span>
      </label>
      <label className="flex flex-col gap-1">
        <span className={FIELD_LABEL}>Good to know, one per line</span>
        <textarea value={goodToKnow} rows={5} onChange={(e) => setGoodToKnow(e.target.value)} className={FIELD} />
      </label>
      <fieldset className="flex flex-col gap-3">
        <legend className={`${FIELD_LABEL} mb-1`}>FAQs</legend>
        {faqs.map((f, i) => (
          <div key={i} className="flex gap-2 items-start">
            <div className="flex flex-col gap-1 flex-1">
              <input
                aria-label={`Question ${i + 1}`}
                placeholder="Question"
                value={f.q}
                maxLength={300}
                onChange={(e) => setFaq(i, "q", e.target.value)}
                className={`${FIELD} font-semibold`}
              />
              <textarea
                aria-label={`Answer ${i + 1}`}
                placeholder="Answer"
                value={f.a}
                maxLength={3000}
                rows={2}
                onChange={(e) => setFaq(i, "a", e.target.value)}
                className={FIELD}
              />
            </div>
            <button
              type="button"
              aria-label={`Remove question ${i + 1}`}
              onClick={() => setFaqs((list) => list.filter((_, j) => j !== i))}
              className="p-2 hover:bg-black/5"
            >
              <X size={14} aria-hidden />
            </button>
          </div>
        ))}
        <button
          type="button"
          disabled={faqs.length >= 30}
          onClick={() => setFaqs((list) => [...list, { q: "", a: "" }])}
          className="self-start inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[2px] border-b border-black/20 hover:opacity-60 disabled:opacity-30"
        >
          <Plus size={12} aria-hidden />
          Add a question
        </button>
        {halfFaq && <p className="text-[11px] font-semibold text-amber-700">Every question needs an answer.</p>}
      </fieldset>
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={busy || halfFaq}
          className="bg-black text-white px-5 py-2 text-[10px] font-bold uppercase tracking-[2px] disabled:opacity-40"
        >
          Save
        </button>
        <button
          type="button"
          disabled={busy || !hotel.guide_body}
          onClick={() => {
            if (confirm(`Remove the guide from ${hotel.name}? Its page goes back to the partner's description.`)) {
              onSave({ bestFor: "", body: "", goodToKnow: [], faqs: [] });
            }
          }}
          className="border border-black/20 px-5 py-2 text-[10px] font-bold uppercase tracking-[2px] disabled:opacity-30"
        >
          Remove guide
        </button>
        <button type="button" onClick={onClose} className="px-3 py-2 text-[10px] font-bold uppercase tracking-[2px] text-black/60">
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function AdminHotels() {
  const router = useRouter();
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [liteapi, setLiteapi] = useState<LiteapiMode | null>(null);
  // null: no rooms that night; "failed": Nuitee didn't answer.
  const [prices, setPrices] = useState<Record<string, number | null | "failed">>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(0);
  // The SEO, guide or French form open under a row.
  const [editor, setEditor] = useState<{ id: string; form: "seo" | "guide" | "fr" } | null>(null);
  const [guidesReady, setGuidesReady] = useState(true);

  const load = useCallback(
    async () => {
      const res = await fetch("/api/admin/hotels", { cache: "no-store" }).catch(() => null);
      if (res?.status === 401) {
        router.push("/admin/login");
        return;
      }
      const body = await res?.json().catch(() => null);
      if (!res?.ok) {
        setError(body?.error ?? "Could not load the hotels.");
        setLoading(false);
        return;
      }
      setError("");
      setHotels(body.hotels);
      setLastSync(body.lastSync);
      setLiteapi(body.liteapi ?? null);
      setGuidesReady(body.guides !== false);
      setLoading(false);
    },
    [router],
  );

  useEffect(() => {
    // The fetch's state updates happen after it resolves, not during the effect.
    void Promise.resolve().then(() => load());
  }, [load]);

  const featured = hotels.filter((h) => h.featured);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      hotels.filter(
        (h) =>
          (!region || (region === "none" ? !h.governorate : h.governorate === region)) &&
          (!kind || h.kind === kind) &&
          (!q || h.name.toLowerCase().includes(q) || (h.city ?? "").toLowerCase().includes(q)),
      ),
    [hotels, region, kind, q],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rows = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  // Today's card price, as guests see it, for the rows on this page only
  // (each is a supplier call). Villas are on request, never priced.
  const wanted = rows
    .filter((h) => h.in_feed && !h.hidden && h.kind !== "home" && !(h.liteapi_id in prices))
    .map((h) => h.liteapi_id)
    .join(",");
  // Each stay is asked for once, even while its answer is still on the way.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const ids = wanted ? wanted.split(",").filter((id) => !asked.current.has(id)) : [];
    if (ids.length === 0) return;
    for (const id of ids) asked.current.add(id);
    for (let i = 0; i < ids.length; i += 30) {
      const batch = ids.slice(i, i + 30);
      fetch(`/api/hotels/prices?ids=${batch.join(",")}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((body: { prices?: Record<string, number | null> } | null) =>
          setPrices((prev) => ({
            ...prev,
            ...Object.fromEntries(batch.map((id) => [id, body ? (body.prices?.[id] ?? null) : "failed"])),
          })),
        );
    }
  }, [wanted]);

  /** Shows the change at once, saves it, then re-reads the list (the server's word wins). */
  const patch = async (key: string, body: object, optimistic: (list: Hotel[]) => Hotel[]) => {
    setBusy(key);
    setHotels(optimistic);
    const res = await fetch("/api/admin/hotels", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (!res?.ok) {
      const b = await res?.json().catch(() => null);
      alert(b?.error ?? "Could not save. Please try again.");
    }
    await load();
    setBusy(null);
    return !!res?.ok;
  };

  const saveSeo = async (h: Hotel, title: string, description: string) => {
    const seo_title = title.trim() || null;
    const seo_description = description.trim() || null;
    const ok = await patch(`seo:${h.id}`, { id: h.id, seo_title, seo_description }, (list) =>
      list.map((x) => (x.id === h.id ? { ...x, seo_title, seo_description } : x)),
    );
    if (ok) setEditor(null);
  };

  const saveGuide = async (h: Hotel, g: { bestFor: string; body: string; goodToKnow: string[]; faqs: GuideFaq[] }) => {
    const fields = {
      guide_best_for: g.bestFor.trim() || null,
      guide_body: g.body.trim() || null,
      guide_good_to_know: g.goodToKnow.map((s) => s.trim()).filter(Boolean),
      guide_faqs: g.faqs.map((f) => ({ q: f.q.trim(), a: f.a.trim() })).filter((f) => f.q || f.a),
    };
    const ok = await patch(`guide:${h.id}`, { id: h.id, ...fields }, (list) =>
      list.map((x) => (x.id === h.id ? { ...x, ...fields } : x)),
    );
    if (ok) setEditor(null);
  };

  const move = (id: string, dir: -1 | 1) => {
    const order = featured.map((h) => h.id);
    const i = order.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j]!, order[i]!];
    void patch(`move:${id}`, { order }, (list) => {
      const byId = new Map(list.map((h) => [h.id, h]));
      return [...order.map((oid) => byId.get(oid)!), ...list.filter((h) => !h.featured)];
    });
  };

  const sync = async () => {
    setSyncing(true);
    setSyncResult(null);
    const res = await fetch("/api/admin/hotels/sync", { method: "POST" }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setSyncing(false);
    if (!res?.ok) {
      alert(body?.error ?? "The sync failed. Please try again in a minute.");
      return;
    }
    setSyncResult(body);
    await load();
  };

  const shownCount = hotels.filter((h) => h.in_feed && !h.hidden).length;

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
        <div>
          <h1 className="text-4xl font-black tracking-tighter uppercase text-black">Stays</h1>
          <p className="text-sm text-black/40 font-semibold mt-1">
            {`${shownCount} on the site · ${featured.length} featured · last sync ${when(lastSync)}`}
          </p>
          {liteapi && <KeyMode mode={liteapi} />}
          <p className="text-sm text-black/60 font-medium mt-3 max-w-2xl">
            The list comes from Nuitee every night, for all of Tunisia: hotels with 4 stars or more rated 8.5+ by at
            least 50 guests, dars and guest houses rated 8.5+ (20 reviews), and villas rated 9+ (10 reviews), shown
            on request. A region with fewer than 3 gets its best hotels and dars rated 7.5+. Featured stays show on
            the homepage in this order; until any are featured, the best-rated ones do. Hidden stays are taken off
            the site. Change a stay&apos;s region if the sync placed it wrong; Auto puts it back.
          </p>
        </div>
        <button
          type="button"
          onClick={sync}
          disabled={syncing}
          className="flex items-center justify-center gap-2 bg-black text-white px-6 py-3 text-xs font-bold uppercase tracking-[2px] hover:bg-black/80 transition-colors disabled:opacity-40 shrink-0"
        >
          <RefreshCw size={16} className={syncing ? "animate-spin" : ""} aria-hidden />
          {syncing ? "Syncing, up to a minute" : "Sync now"}
        </button>
      </div>

      <TranslateFrench kinds={["hotel", "estate", "service"]} what="stays, estates and services" />

      {syncResult && (
        <div role="status" className="bg-white border border-black/20 p-6 mb-8 text-sm">
          <p className="font-bold uppercase tracking-widest text-xs mb-2">Sync finished</p>
          <p>
            {`${syncResult.inFeed} stays in the list` +
              (syncResult.byKind
                ? ` (${syncResult.byKind.hotel} hotels, ${syncResult.byKind.dar} dars, ${syncResult.byKind.home} villas)`
                : "") +
              `. ${syncResult.detailsFetched} refreshed from Nuitee.`}
          </p>
          {(syncResult.detailsWaiting ?? 0) > 0 && (
            <p>{`${syncResult.detailsWaiting} still show only one photo: press Sync now again, or the nightly sync will fetch them.`}</p>
          )}
          {syncResult.added.length > 0 && <p>{`Added: ${syncResult.added.join(", ")}.`}</p>}
          {syncResult.dropped.length > 0 && <p>{`No longer matching, taken off the site: ${syncResult.dropped.join(", ")}.`}</p>}
          {(syncResult.guides?.filled.length ?? 0) > 0 && (
            <p>{`Stay guides added: ${syncResult.guides!.filled.length} (${syncResult.guides!.filled.join(", ")}).`}</p>
          )}
          {syncResult.guides?.skipped && <p className="text-amber-800">{`Stay guides not added: ${syncResult.guides.skipped}`}</p>}
          {(syncResult.guides?.missing.length ?? 0) > 0 && (
            <p className="text-amber-800">{`Stay guides with no matching stay: ${syncResult.guides!.missing.join(", ")}.`}</p>
          )}
          {syncResult.detailsFailed.length > 0 && (
            <p className="text-red-700">{`Details not refreshed (retried next sync): ${syncResult.detailsFailed.join(", ")}.`}</p>
          )}
        </div>
      )}

      {loading ? (
        <div className="text-sm font-bold uppercase tracking-widest text-black/30 animate-pulse">Loading...</div>
      ) : error ? (
        <div className="bg-white border border-black/20 p-8 text-sm font-bold text-red-700">{error}</div>
      ) : hotels.length === 0 ? (
        <div className="bg-white border border-black/20 p-16 text-center text-sm text-black/40 font-bold uppercase tracking-widest">
          No stays yet. Press Sync now.
        </div>
      ) : (
        <>
        <div className="flex flex-col md:flex-row gap-4 mb-4">
          <input
            type="search"
            aria-label="Search stays by name or town"
            placeholder="Search name or town"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            className="bg-white border border-black/20 px-4 py-3 text-sm font-semibold md:w-72"
          />
          <select
            aria-label="Filter by region"
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              setPage(0);
            }}
            className="bg-white border border-black/20 px-4 py-3 text-sm font-semibold"
          >
            <option value="">{`All regions (${hotels.length})`}</option>
            {GOVERNORATES.map((g) => {
              const n = hotels.filter((h) => h.governorate === g.slug).length;
              return n > 0 ? (
                <option key={g.slug} value={g.slug}>{`${g.name} (${n})`}</option>
              ) : null;
            })}
            {hotels.some((h) => !h.governorate) && (
              <option value="none">{`No region yet (${hotels.filter((h) => !h.governorate).length})`}</option>
            )}
          </select>
          <select
            aria-label="Filter by kind of stay"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setPage(0);
            }}
            className="bg-white border border-black/20 px-4 py-3 text-sm font-semibold"
          >
            <option value="">All kinds</option>
            <option value="hotel">Hotels</option>
            <option value="dar">Dars & guest houses</option>
            <option value="home">Villas & residences</option>
          </select>
          <p role="status" className="text-xs font-bold text-black/40 self-center">
            {`${filtered.length} ${filtered.length === 1 ? "stay" : "stays"}`}
          </p>
        </div>
        <div className="bg-white border border-black/20 overflow-x-auto">
          <table className="w-full text-left min-w-[1000px]">
            <thead>
              <tr className="border-b border-black/20 text-[10px] font-bold uppercase tracking-[2px] text-black/40">
                <th className="px-4 py-4">Stay</th>
                <th className="px-4 py-4">Region</th>
                <th className="px-4 py-4">Rating</th>
                <th className="px-4 py-4">From / night</th>
                <th className="px-4 py-4">Status</th>
                <th className="px-4 py-4 text-center">Featured</th>
                <th className="px-4 py-4 text-center">Order</th>
                <th className="px-4 py-4 text-center">Hidden</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((h) => {
                const fi = featured.findIndex((f) => f.id === h.id);
                const onSite = h.in_feed && !h.hidden;
                const price = prices[h.liteapi_id];
                const custom = !!(h.seo_title || h.seo_description);
                const hasGuide = !!h.guide_body;
                const open = editor?.id === h.id ? editor.form : null;
                return (
                  <Fragment key={h.id}>
                  <tr className={`border-b border-black/5 ${onSite ? "" : "opacity-60"}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-4">
                        <div className="w-20 h-14 bg-black/5 shrink-0 overflow-hidden">
                          {h.photo && (
                            // eslint-disable-next-line @next/next/no-img-element -- a thumbnail from Nuitee's CDN, not worth proxying
                            <img src={h.photo} alt="" loading="lazy" className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <a
                            href={`/listings/${h.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-bold text-black hover:opacity-60 inline-flex items-center gap-1"
                          >
                            {h.name}
                            <ExternalLink size={12} aria-hidden />
                          </a>
                          <p className="text-[11px] font-semibold text-black/50">
                            {`${KIND_NAMES[h.kind] ?? "Hotel"} · ${placeLine(h.city, governorateName(h.governorate) || placeName(h.destination_slug))}`}
                          </p>
                          <div className="flex flex-wrap gap-x-4">
                            <button
                              type="button"
                              aria-expanded={open === "seo"}
                              onClick={() => setEditor(open === "seo" ? null : { id: h.id, form: "seo" })}
                              className={`mt-1 whitespace-nowrap text-[10px] font-bold uppercase tracking-[2px] border-b ${
                                custom ? "text-black border-black" : "text-black/40 border-black/20"
                              } hover:opacity-60`}
                            >
                              {custom ? "SEO: custom" : "SEO: generated"}
                            </button>
                            <button
                              type="button"
                              aria-expanded={open === "guide"}
                              onClick={() => setEditor(open === "guide" ? null : { id: h.id, form: "guide" })}
                              className={`mt-1 whitespace-nowrap text-[10px] font-bold uppercase tracking-[2px] border-b ${
                                hasGuide ? "text-black border-black" : "text-black/40 border-black/20"
                              } hover:opacity-60`}
                            >
                              {hasGuide ? "Guide: written" : "Guide: none"}
                            </button>
                            <span className="mt-1">
                              <FrenchChip
                                status={h.fr_status}
                                expanded={open === "fr"}
                                label={h.name}
                                onClick={() => setEditor(open === "fr" ? null : { id: h.id, form: "fr" })}
                              />
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Region of ${h.name}`}
                        value={h.governorate_override ?? ""}
                        disabled={busy !== null}
                        onChange={(e) => {
                          const governorate = e.target.value || null;
                          void patch(`g:${h.id}`, { id: h.id, governorate }, (list) =>
                            list.map((x) =>
                              x.id === h.id
                                ? { ...x, governorate_override: governorate, governorate: governorate ?? x.governorate_auto }
                                : x,
                            ),
                          );
                        }}
                        className={`bg-transparent border px-2 py-1 text-xs font-semibold max-w-40 ${
                          h.governorate_override ? "border-black" : "border-black/20"
                        }`}
                      >
                        <option value="">{`Auto: ${governorateName(h.governorate_auto) || "none"}`}</option>
                        {GOVERNORATES.map((g) => (
                          <option key={g.slug} value={g.slug}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-sm font-bold whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Star size={12} aria-hidden className="fill-black" />
                        {`${h.stars ?? "–"} · ${oneDecimal(h.rating)} (${h.review_count ?? 0})`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm font-bold whitespace-nowrap">
                      {!onSite
                        ? "–"
                        : h.kind === "home"
                          ? "On request"
                          : price === undefined
                            ? "…"
                            : price === "failed"
                              ? "Unavailable"
                              : price === null
                                ? "No rooms"
                                : `€${Math.round(price)}`}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-[2px] px-2 py-1 whitespace-nowrap ${
                          !h.in_feed ? "bg-amber-100 text-amber-900" : h.hidden ? "bg-black/10" : "bg-green-100 text-green-900"
                        }`}
                      >
                        {!h.in_feed ? "No longer matches" : h.hidden ? "Hidden" : "On the site"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Feature ${h.name} on the homepage`}
                        checked={h.featured}
                        disabled={busy !== null || !h.in_feed}
                        onChange={(e) => {
                          const featured = e.target.checked;
                          void patch(`f:${h.id}`, { id: h.id, featured }, (list) =>
                            list.map((x) => (x.id === h.id ? { ...x, featured } : x)),
                          );
                        }}
                        className="w-4 h-4 accent-black cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3">
                      {fi >= 0 && (
                        <div className="flex items-center justify-center gap-1">
                          <span className="text-xs font-bold w-5 text-center">{String(fi + 1)}</span>
                          <button
                            type="button"
                            aria-label={`Move ${h.name} up`}
                            disabled={busy !== null || fi === 0}
                            onClick={() => move(h.id, -1)}
                            className="p-1 hover:bg-black/5 disabled:opacity-20"
                          >
                            <ArrowUp size={14} aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${h.name} down`}
                            disabled={busy !== null || fi === featured.length - 1}
                            onClick={() => move(h.id, 1)}
                            className="p-1 hover:bg-black/5 disabled:opacity-20"
                          >
                            <ArrowDown size={14} aria-hidden />
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Hide ${h.name} from the site`}
                        checked={h.hidden}
                        disabled={busy !== null}
                        onChange={(e) => {
                          const hidden = e.target.checked;
                          void patch(`h:${h.id}`, { id: h.id, hidden }, (list) =>
                            list.map((x) => (x.id === h.id ? { ...x, hidden } : x)),
                          );
                        }}
                        className="w-4 h-4 accent-black cursor-pointer"
                      />
                    </td>
                  </tr>
                  {open && (
                    <tr className="border-b border-black/10 bg-black/[0.02]">
                      <td colSpan={8} className="px-4 py-5">
                        {open === "seo" ? (
                          <SeoEditor
                            hotel={h}
                            busy={busy !== null}
                            onSave={(title, description) => void saveSeo(h, title, description)}
                            onClose={() => setEditor(null)}
                          />
                        ) : open === "guide" ? (
                          <GuideEditor
                            hotel={h}
                            available={guidesReady}
                            busy={busy !== null}
                            onSave={(guide) => void saveGuide(h, guide)}
                            onClose={() => setEditor(null)}
                          />
                        ) : (
                          <FrenchEditor
                            entity="hotel"
                            itemKey={h.id}
                            onClose={() => setEditor(null)}
                            onSaved={(fr_status) => setHotels((list) => list.map((x) => (x.id === h.id ? { ...x, fr_status } : x)))}
                          />
                        )}
                      </td>
                    </tr>
                  )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-end gap-4 mt-4 text-xs font-bold uppercase tracking-[2px]">
            <button
              type="button"
              onClick={() => setPage(current - 1)}
              disabled={current === 0}
              className="px-4 py-2 border border-black/20 bg-white disabled:opacity-30"
            >
              Previous
            </button>
            <span>{`Page ${current + 1} of ${pages}`}</span>
            <button
              type="button"
              onClick={() => setPage(current + 1)}
              disabled={current >= pages - 1}
              className="px-4 py-2 border border-black/20 bg-white disabled:opacity-30"
            >
              Next
            </button>
          </nav>
        )}
        </>
      )}
    </div>
  );
}
