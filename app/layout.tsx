import type { Metadata } from "next";
import localFont from "next/font/local";
import { SITE_URL, SITE_CONFIG } from "@/lib/site-config";
import { OG_DEFAULTS, TWITTER_DEFAULTS } from "@/lib/og";
import SiteAnalytics from "@/app/components/SiteAnalytics";
import { DOM_GUARD_SCRIPT } from "@/app/components/domGuard";
import { JsonLd, organizationSchema } from "@/lib/structured-data";
import "./globals.css";

// DM Sans, self-hosted (app/font-files/README.md). Loading it from Google Fonts
// at build time failed some Vercel builds: Google sometimes answered with a
// stylesheet Turbopack could not read ("next/font/google queries have exactly
// one entry"). The file is the same font Google serves, as one variable file.
const dmSans = localFont({
  src: "./font-files/DMSans-variable.woff2",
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

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_CONFIG.name} | ${SITE_CONFIG.tagline}`,
    template: `%s | ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.description,
  // "./" resolves against metadataBase AND the current route, so one line
  // gives every page its own canonical, including dynamic ones. A bare "/"
  // would make every page claim the homepage.
  alternates: { canonical: "./" },
  // app/favicon.ico is picked up by convention. These are the surfaces that
  // convention does not cover: the iOS home screen, the Android launcher and
  // the SVG some browsers prefer for the tab.
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icons/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    ...OG_DEFAULTS,
    url: "./",
  },
  twitter: TWITTER_DEFAULTS,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: the intro's inline script sets data-intro on <html> before React hydrates
    // The font variable sits on <html>, not <body>: Tailwind defines
    // --font-sans: var(--font-dm-sans) on :root, and a custom property that
    // refers to one only defined lower down resolves to nothing there, which
    // silently left the whole site on the system font.
    <html lang="en" className={`${dmSans.variable} scroll-smooth`} suppressHydrationWarning>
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
        <JsonLd data={organizationSchema()} />
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
