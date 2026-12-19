/**
 * Text still in English on a French page (a stay's description, a guide not
 * translated yet), marked lang="en" for screen readers and search engines.
 * Off, it adds nothing to the page.
 */
export function EnglishPart({ on, children }: { on: boolean; children: React.ReactNode }) {
  return on ? <div lang="en">{children}</div> : <>{children}</>;
}
