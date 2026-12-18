"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ERROR_TEXT } from "@/lib/i18n/text/shell";
import { localePath, type Locale } from "@/lib/i18n/locales";

// Catches render errors below a root layout. global-error.tsx handles
// failures in a root layout itself, which this cannot reach.

export type ErrorProps = { error: Error & { digest?: string }; reset: () => void };

export function ErrorView({ error, reset, locale }: ErrorProps & { locale: Locale }) {
  const text = ERROR_TEXT[locale];
  useEffect(() => {
    // The digest is the only handle on the server-side stack, which is
    // deliberately not sent to the browser. Logged so it can be correlated.
    console.error("[error boundary]", { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <div className="bg-white text-black min-h-screen flex flex-col">
      <div className="flex-grow max-w-[1600px] w-full mx-auto px-6 lg:px-12 pt-32 pb-24">
        <p className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8">{text.eyebrow}</p>
        <h1 className="text-6xl md:text-9xl font-black uppercase tracking-tighter leading-none border-b-2 border-black pb-8 mb-10">
          {text.heading}
        </h1>
        <p className="text-xl md:text-2xl font-medium tracking-tight max-w-2xl mb-6">{text.body}</p>
        {error.digest && (
          <p className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-16">
            {text.reference} {error.digest}
          </p>
        )}

        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            onClick={reset}
            className="bg-black text-white px-10 py-5 text-xs font-bold uppercase tracking-[3px] hover:bg-black/80 transition-colors"
          >
            {text.reload}
          </button>
          <Link
            href={localePath(locale, "/")}
            className="border-2 border-black px-10 py-5 text-xs font-bold uppercase tracking-[3px] hover:bg-black hover:text-white transition-colors"
          >
            {text.home}
          </Link>
          <Link
            href={localePath(locale, "/contact")}
            className="border-2 border-black px-10 py-5 text-xs font-bold uppercase tracking-[3px] hover:bg-black hover:text-white transition-colors"
          >
            {text.concierge}
          </Link>
        </div>
      </div>
    </div>
  );
}
