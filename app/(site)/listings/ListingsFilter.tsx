"use client";

import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import { FILTER_TEXT } from "@/lib/i18n/text/stay";

/**
 * The filters, and nothing else: a region (one of Tunisia's governorates)
 * and a kind of stay.
 *
 * The cards are rendered on the server and handed in as `children`. They are
 * in the initial HTML, so the browser can start fetching the images before
 * any JavaScript arrives. All this component does is decide which of them are
 * displayed, which is the only part that genuinely needs state.
 *
 * Filtering hides with CSS rather than unmounting, so switching never
 * re-downloads an image that was already fetched.
 *
 * The choice lives in the URL (?region=nabeul&type=dar), so a filtered list
 * can be shared. It is read from the address bar in the browser rather than
 * through the page's search params, which would make the page dynamic or
 * leave the grid out of the static HTML.
 */

export type FilterOption = { value: string; label: string };
/** A region's guide: where it is and the place it is about ("Tunis"). */
export type RegionGuideLink = { href: string; place: string };

const URL_EVENT = "hightunis:listings-filter";

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(URL_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(URL_EVENT, onChange);
  };
}
const readSearch = () => window.location.search;
const serverSearch = () => "";

function setParam(name: string, value: string) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new Event(URL_EVENT));
}

const chipClass = (on: boolean) =>
  `px-6 py-3 text-[10px] font-bold uppercase tracking-[2px] transition-colors border border-black ${
    on ? "bg-black text-white" : "bg-transparent text-black hover:bg-black/10"
  }`;

export default function ListingsFilter({
  regions,
  types,
  regionOptions,
  typeOptions,
  guides = {},
  children,
}: {
  /** One entry per child, in the same order: its governorate (null: shown under "all" only). */
  regions: (string | null)[];
  /** One entry per child: its kind of stay. */
  types: string[];
  /** The regions to offer, in order (north to south), with what to call them. */
  regionOptions: FilterOption[];
  typeOptions: FilterOption[];
  /** The guide for a region, by region, linked while that region is chosen. */
  guides?: Record<string, RegionGuideLink>;
  children: ReactNode[];
}) {
  const text = FILTER_TEXT[useLocale()];
  const search = useSyncExternalStore(subscribe, readSearch, serverSearch);
  const params = new URLSearchParams(search);
  // Only values on offer count: an old or mistyped link shows everything.
  const region = regionOptions.some((o) => o.value === params.get("region")) ? params.get("region")! : "";
  const type = typeOptions.some((o) => o.value === params.get("type")) ? params.get("type")! : "";

  const guide = region ? guides[region] : undefined;

  const shown = children.map((_, i) => (!region || regions[i] === region) && (!type || types[i] === type));
  const count = shown.filter(Boolean).length;
  // What each region holds under the chosen kind, for the select's labels.
  const inRegion = (value: string) => regions.filter((r, i) => r === value && (!type || types[i] === type)).length;

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-end gap-6 mb-6">
        <label className="flex flex-col gap-2 lg:w-80 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-[2px] text-black/60">{text.region}</span>
          <select
            value={region}
            onChange={(e) => setParam("region", e.target.value)}
            className="bg-transparent border-b-2 border-black pb-3 font-bold uppercase tracking-widest text-sm w-full cursor-pointer"
          >
            <option value="">{text.allTunisia(type ? types.filter((t) => t === type).length : children.length)}</option>
            {regionOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {`${o.label} (${inRegion(o.value)})`}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-3" role="group" aria-label={text.kindGroup}>
          <button type="button" onClick={() => setParam("type", "")} aria-pressed={!type} className={chipClass(!type)}>
            {text.allStays}
          </button>
          {typeOptions.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setParam("type", o.value)}
              aria-pressed={type === o.value}
              className={chipClass(type === o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className={`text-[10px] font-bold uppercase tracking-[2px] text-black/60 ${guide ? "mb-4" : "mb-12"}`}>
        {text.count(count)}
      </p>
      {guide && (
        <p className="text-base font-medium text-black/70 mb-12">
          {text.newTo(guide.place)}{" "}
          <Link href={guide.href} className="text-black font-bold border-b border-black hover:opacity-50 transition-opacity">
            {text.readGuide}
          </Link>
        </p>
      )}

      {/*
        The cards carry h3 headings, which follow the page h1 with nothing in
        between. Naming the grid restores the order for anyone navigating by
        heading; it is not shown because the filters above already say what
        this is to someone who can see them.
      */}
      <h2 className="sr-only">{text.gridHeading}</h2>

      {count === 0 && (
        <p className="text-sm font-bold uppercase tracking-widest text-black/60 py-16">
          {text.empty}
        </p>
      )}

      {/*
        Four from xl, stepping 1 / 2 / 3 / 4, so the jump to four happens
        where a card is still ~360px wide rather than squeezing four into a
        tablet.
      */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-6 gap-y-16">
        {children.map((child, i) => (
          // hidden rather than unmounted: the browser keeps the decoded image.
          <div key={i} hidden={!shown[i]}>
            {child}
          </div>
        ))}
      </div>
    </>
  );
}
