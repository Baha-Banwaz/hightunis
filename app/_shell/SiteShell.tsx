import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import PageTransition from "@/app/components/PageTransition";
import SmoothScroll from "@/app/components/SmoothScroll";
import StickyMobileCta from "@/app/components/StickyMobileCta";
import { PlannerProvider } from "@/app/components/planner/PlannerProvider";
import { LocaleProvider } from "@/app/components/LocaleProvider";
import { INTRO_SCRIPT } from "@/app/components/introScript";
import { SITE_TEXT } from "@/lib/i18n/text/shell";
import type { Locale } from "@/lib/i18n/locales";

/** The public site around each page, in either language: nav, planner, footer. */
export function SiteShell({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <LocaleProvider locale={locale}>
      <SmoothScroll>
        {/* Runs as the HTML is parsed, before the page is drawn: it decides
            whether this visit plays the homepage hero's entrance. */}
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
        <PlannerProvider>
          {/* First thing in the tab order: lets a keyboard or screen reader user
              jump the whole navigation. Visible only while focused. */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:bg-black focus:text-white focus:px-6 focus:py-3 focus:text-xs focus:font-bold focus:uppercase focus:tracking-[2px]"
          >
            {SITE_TEXT[locale].skipToContent}
          </a>
          <Navbar />
          <main id="main-content" tabIndex={-1} className="flex-grow flex flex-col pt-0">
            <PageTransition>{children}</PageTransition>
          </main>
          <Footer locale={locale} />
          <StickyMobileCta />
        </PlannerProvider>
      </SmoothScroll>
    </LocaleProvider>
  );
}
