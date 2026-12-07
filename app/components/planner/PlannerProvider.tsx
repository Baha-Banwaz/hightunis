"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";

/**
 * Opens the AI trip planner from anywhere on the public site: the hero search
 * bar on the homepage and the fixed bottom bar on phones.
 *
 * The panel itself is loaded with next/dynamic on first open, so the planner
 * adds nothing to the first load of any page; the provider is a few hundred
 * bytes of context.
 */

type PlannerContextValue = {
  /** Opens the panel. A prefill is sent as the guest's first message. */
  open: (prefill?: string) => void;
  close: () => void;
  isOpen: boolean;
};

const PlannerContext = createContext<PlannerContextValue | null>(null);

const PlannerPanel = dynamic(() => import("./PlannerPanel"), { ssr: false });

export function PlannerProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  // Bumped on every open with text, so the panel can tell a new prefill from
  // a re-render with the same one.
  const [request, setRequest] = useState<{ text: string; id: number } | null>(null);
  const [hasOpened, setHasOpened] = useState(false);
  // Where focus was before the panel opened, so closing can put it back.
  const returnFocus = useRef<HTMLElement | null>(null);

  const open = useCallback((prefill?: string) => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const text = prefill?.trim();
    if (text) setRequest((prev) => ({ text, id: (prev?.id ?? 0) + 1 }));
    setHasOpened(true);
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    // After the panel has gone, or the browser drops the focus call.
    requestAnimationFrame(() => returnFocus.current?.focus({ preventScroll: true }));
  }, []);

  const value = useMemo(() => ({ open, close, isOpen }), [open, close, isOpen]);

  return (
    <PlannerContext.Provider value={value}>
      {children}
      {hasOpened && <PlannerPanel isOpen={isOpen} onClose={close} request={request} />}
    </PlannerContext.Provider>
  );
}

export function usePlanner(): PlannerContextValue {
  const ctx = useContext(PlannerContext);
  if (!ctx) throw new Error("usePlanner must be used inside <PlannerProvider>");
  return ctx;
}
