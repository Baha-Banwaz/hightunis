"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import { formatEur } from "@/lib/i18n/format";
import { bilingual } from "@/lib/i18n/text";

// Live "from" prices for the stay cards on a page.
//
// The page is static HTML. Each card's LivePrice asks for its price when it
// comes near the screen (or is shown by a filter); LivePriceProvider gathers
// those asks for a moment and sends them to /api/hotels/prices, 30 at a
// time. So prices refresh on every visit, the page stays fast, and a list of
// 150 stays doesn't ask Nuitee for all of them at once. The price is for 2
// adults, 1 night, two weeks out (see lib/hotels/prices.ts).

/** A price, null for "no rooms", "failed" when the request failed. */
type Price = number | null | "failed";

const PricesContext = createContext<Record<string, Price>>({});
const RequestContext = createContext<((id: string) => void) | null>(null);

/** How long asks are gathered before one request goes out. */
const GATHER_MS = 60;
const BATCH = 30;

export function LivePriceProvider({ children }: { children: ReactNode }) {
  const [prices, setPrices] = useState<Record<string, Price>>({});
  const asked = useRef(new Set<string>());
  const pending = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    timer.current = null;
    const ids = [...pending.current];
    pending.current.clear();
    const settle = (batch: string[], value: (id: string) => Price) =>
      setPrices((prev) => ({ ...prev, ...Object.fromEntries(batch.map((id) => [id, value(id)])) }));
    for (let i = 0; i < ids.length; i += BATCH) {
      const batch = ids.slice(i, i + BATCH);
      fetch(`/api/hotels/prices?ids=${encodeURIComponent(batch.join(","))}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
        .then((body: { prices?: Record<string, number | null> }) => settle(batch, (id) => body.prices?.[id] ?? null))
        .catch((err: unknown) => {
          console.warn("[live-price]", err instanceof Error ? err.message : err);
          settle(batch, () => "failed");
        });
    }
  }, []);

  const request = useCallback(
    (id: string) => {
      if (asked.current.has(id)) return;
      asked.current.add(id);
      pending.current.add(id);
      timer.current ??= setTimeout(flush, GATHER_MS);
    },
    [flush],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <RequestContext.Provider value={request}>
      <PricesContext.Provider value={prices}>{children}</PricesContext.Provider>
    </RequestContext.Provider>
  );
}

// The formats live in lib/i18n/format.ts, in both languages; these names
// stay for the components that import them from here.
export { formatEur, formatEurCents } from "@/lib/i18n/format";

const PRICE_TEXT = bilingual(
  { from: (price: string) => `From ${price} / night`, seeDates: "See dates" },
  { from: (price: string) => `À partir de ${price} / nuit`, seeDates: "Voir les dates" },
);

/** A card's price line: "From €240 / night", or "See dates" when none is known. */
export function LivePrice({ hotelId }: { hotelId: string }) {
  const locale = useLocale();
  const text = PRICE_TEXT[locale];
  const request = useContext(RequestContext);
  const price = useContext(PricesContext)[hotelId];
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!request || !el) return;
    if (typeof IntersectionObserver === "undefined") {
      request(hotelId);
      return;
    }
    // A little ahead of the screen, so the price is there when the card is.
    // A card hidden by a filter (display: none) never intersects until shown.
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          request(hotelId);
        }
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [request, hotelId]);

  if (price === undefined) {
    // Holds the line's height so the card doesn't jump when the price lands.
    return <span ref={ref} aria-hidden className="inline-block h-[1em] w-28 animate-pulse bg-black/10 align-middle" />;
  }
  // One string child: a page translator then can't leave React holding a
  // text node it removed (see app/components/domGuard.ts).
  return <span ref={ref}>{typeof price === "number" ? text.from(formatEur(price, locale)) : text.seeDates}</span>;
}
