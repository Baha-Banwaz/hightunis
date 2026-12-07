"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import dynamic from "next/dynamic";

/**
 * Opens the AI trip planner from anywhere on the public site: the hero bar on
 * the homepage, the fixed bottom bar on phones, and the floating orb.
 *
 * The planner is a full-screen chat. Closing it only minimises it: the
 * conversation stays, and an animated orb in the bottom-right corner brings
 * it back. The panel itself is loaded with next/dynamic on first open, so the
 * planner adds nothing to the first load of any page; the provider is a few
 * hundred bytes of context.
 */

/**
 * The shape the chat grows out of: a rounded box on screen, as distances in
 * CSS pixels from the viewport's edges (like CSS inset()), with its corner
 * radius.
 */
export type PlannerOrigin = { top: number; right: number; bottom: number; left: number; radius: number };

type PlannerContextValue = {
  /** Opens the chat. A prefill is sent as the guest's first message. */
  open: (prefill?: string, origin?: PlannerOrigin) => void;
  /** Minimises the chat to the orb; the conversation is kept. */
  close: () => void;
  isOpen: boolean;
  /** True once the chat has been opened on this page view: the orb shows. */
  hasSession: boolean;
};

const PlannerContext = createContext<PlannerContextValue | null>(null);

const PlannerPanel = dynamic(() => import("./PlannerPanel"), { ssr: false });

export function PlannerProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  // Bumped on every open with text, so the panel can tell a new prefill from
  // a re-render with the same one.
  const [request, setRequest] = useState<{ text: string; id: number } | null>(null);
  const [hasOpened, setHasOpened] = useState(false);
  const [origin, setOrigin] = useState<PlannerOrigin | null>(null);
  const open = useCallback((prefill?: string, from?: PlannerOrigin) => {
    const text = prefill?.trim();
    if (text) setRequest((prev) => ({ text, id: (prev?.id ?? 0) + 1 }));
    setOrigin(from ?? null);
    setHasOpened(true);
    setIsOpen(true);
  }, []);

  // Focus moves to the orb, where the chat went: the panel does that.
  const close = useCallback(() => setIsOpen(false), []);

  const value = useMemo(() => ({ open, close, isOpen, hasSession: hasOpened }), [open, close, isOpen, hasOpened]);

  return (
    <PlannerContext.Provider value={value}>
      {children}
      {hasOpened && <PlannerPanel isOpen={isOpen} origin={origin} onOpen={() => open()} onClose={close} request={request} />}
    </PlannerContext.Provider>
  );
}

export function usePlanner(): PlannerContextValue {
  const ctx = useContext(PlannerContext);
  if (!ctx) throw new Error("usePlanner must be used inside <PlannerProvider>");
  return ctx;
}
