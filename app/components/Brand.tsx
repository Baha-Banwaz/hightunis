import { Fragment } from "react";

/*
 * The name is never translated. Browser translators (Chrome, Safari, Edge)
 * skip anything marked translate="no" (the HTML standard) or with the class
 * notranslate (Google's own), and without it French turned HIGHTUNIS into
 * "HAUTS-UNIS". The rest of the page still translates.
 *
 * No "use client": server and client components both use these.
 */

const NAME = /(high\s?tunis)/gi;

/** The name, kept as it is when the page is translated. */
export function Brand({ children = "HighTunis" }: { children?: string }) {
  return (
    <span translate="no" className="notranslate">
      {children}
    </span>
  );
}

/**
 * Text that may mention the name (from the database, the AI concierge or a
 * shared string), with each mention kept untranslated in its own case.
 * Text without it comes back unchanged, a plain string.
 */
export function brandSafe(text: string): React.ReactNode {
  if (!text || !NAME.test(text)) return text;
  NAME.lastIndex = 0;
  return text.split(NAME).map((part, i) =>
    i % 2 === 1 ? <Brand key={i}>{part}</Brand> : <Fragment key={i}>{part}</Fragment>,
  );
}
