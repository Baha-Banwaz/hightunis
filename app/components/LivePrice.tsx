"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

// Live "from" prices for the hotel cards on a page.
//
// The page is static HTML; once it opens, LivePriceProvider asks
// /api/hotels/prices once for every hotel on it, and each card's LivePrice
// shows its own. So prices refresh on every visit while the page stays fast.
// The price is for 2 adults, 1 night, two weeks out (see lib/hotels/prices.ts).

type State =
  | { status: "loading" }
  | { status: "ready"; prices: Record<string, number | null> }
  | { status: "failed" };

const PricesContext = createContext<State | null>(null);

export function LivePriceProvider({ hotelIds, children }: { hotelIds: string[]; children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const key = [...new Set(hotelIds)].join(",");

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    // The route takes at most 30 hotels a request.
    const ids = key.split(",");
    const batches: string[][] = [];
    for (let i = 0; i < ids.length; i += 30) batches.push(ids.slice(i, i + 30));
    Promise.all(
      batches.map((batch) =>
        fetch(`/api/hotels/prices?ids=${encodeURIComponent(batch.join(","))}`, {
          signal: controller.signal,
          cache: "no-store",
        }).then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status))))),
      ),
    )
      .then((bodies: { prices?: Record<string, number | null> }[]) =>
        setState({ status: "ready", prices: Object.assign({}, ...bodies.map((b) => b.prices ?? {})) }),
      )
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          console.warn("[live-price]", err instanceof Error ? err.message : err);
          setState({ status: "failed" });
        }
      });
    return () => controller.abort();
  }, [key]);

  return <PricesContext.Provider value={state}>{children}</PricesContext.Provider>;
}

const eur = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export function formatEur(amount: number): string {
  return eur.format(Math.round(amount));
}

const eurCents = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

/** To the cent, for small sums such as a city tax: €7.45, not €7. */
export function formatEurCents(amount: number): string {
  return eurCents.format(amount);
}

/** A card's price line: "From €240 / night", or "See dates" when none is known. */
export function LivePrice({ hotelId }: { hotelId: string }) {
  const state = useContext(PricesContext);
  if (!state || state.status === "loading") {
    // Holds the line's height so the card doesn't jump when the price lands.
    return (
      <span aria-hidden className="inline-block h-[1em] w-28 animate-pulse bg-black/10 align-middle" />
    );
  }
  const price = state.status === "ready" ? state.prices[hotelId] : null;
  // One string child: a page translator then can't leave React holding a
  // text node it removed (see app/components/domGuard.ts).
  return <span>{typeof price === "number" ? `From ${formatEur(price)} / night` : "See dates"}</span>;
}
