import localFont from "next/font/local";
import SiteAnalytics from "@/app/components/SiteAnalytics";
import { DOM_GUARD_SCRIPT } from "@/app/components/domGuard";
import { JsonLd, organizationSchema } from "@/lib/structured-data";
import { HTML_LANG, type Locale } from "@/lib/i18n/locales";
import "../globals.css";

// DM Sans, self-hosted (app/font-files/README.md). Loading it from Google Fonts
// at build time failed some Vercel builds: Google sometimes answered with a
// stylesheet Turbopack could not read ("next/font/google queries have exactly
// one entry"). The file is the same font Google serves, as one variable file.
const dmSans = localFont({
  src: "../font-files/DMSans-variable.woff2",
  // The site uses 400, 500, 600, 700 and 900; the variable file covers all.
  weight: "100 1000",
  style: "normal",
  variable: "--font-dm-sans",
  // Fall back to the system stack while the webfont loads, then swap, rather
  // than holding text invisible. Arial metrics are adjusted to DM Sans, as
  // next/font/google did, so the swap does not shift the layout.
  display: "swap",
  adjustFontFallback: "Arial",
});

/**
 * The <html> document every root layout renders: the site (English), the
 * French site (/fr), the admin and the global 404. There is one root layout
 * per language because <html lang> has to be right in the HTML the server
 * sends, and a single root layout cannot know which language a page is in
 * without making every page dynamic.
 */
export function RootDocument({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the intro's inline script sets data-intro on <html> before React hydrates
    // The font variable sits on <html>, not <body>: Tailwind defines
    // --font-sans: var(--font-dm-sans) on :root, and a custom property that
    // refers to one only defined lower down resolves to nothing there, which
    // silently left the whole site on the system font.
    <html lang={HTML_LANG[locale]} className={`${dmSans.variable} scroll-smooth`} suppressHydrationWarning>
      <head>
        {/* Before React: keeps a browser-translated page from crashing. See domGuard.ts. */}
        <script dangerouslySetInnerHTML={{ __html: DOM_GUARD_SCRIPT }} />
      </head>
      {/* suppressHydrationWarning: browser extensions inject attributes into <body> before React hydrates */}
      <body
        suppressHydrationWarning
        className="font-sans min-h-screen flex flex-col antialiased bg-white text-rich-black"
      >
        {/* Who we are, on every page (pages add their own BreadcrumbList etc.) */}
        <JsonLd data={organizationSchema(locale)} />
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
