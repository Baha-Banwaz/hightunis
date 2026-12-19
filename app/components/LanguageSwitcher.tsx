"use client";

import { usePathname } from "next/navigation";
import { useLocale } from "./LocaleProvider";
import { switchPath, type Locale } from "@/lib/i18n/locales";
import { SWITCHER_TEXT } from "@/lib/i18n/text/shell";

/**
 * EN | FR: each links to this page in that language (or that language's home
 * page when this page has no twin). Plain <a>, not next/link: the two
 * languages have their own root layouts, so the switch is a full page load
 * either way. No redirect ever happens on its own: the reader chooses.
 */
export function LanguageSwitcher({ className = "", tone = "inherit" }: { className?: string; tone?: "inherit" | "light" }) {
  const pathname = usePathname();
  const current = useLocale();
  const muted = tone === "light" ? "text-white/50" : "opacity-50";
  return (
    <p className={`flex items-center gap-2 ${className}`}>
      {(["en", "fr"] as const satisfies readonly Locale[]).map((locale, i) => {
        const text = SWITCHER_TEXT[locale];
        const active = locale === current;
        return (
          <span key={locale} className="flex items-center gap-2">
            {i > 0 && (
              <span aria-hidden="true" className={muted}>
                |
              </span>
            )}
            <a
              href={switchPath(pathname, locale)}
              hrefLang={text.lang}
              lang={text.lang}
              title={text.title}
              aria-label={text.title}
              aria-current={active ? "true" : undefined}
              className={`transition-opacity hover:opacity-50 ${active ? "border-b border-current" : muted}`}
            >
              {text.label}
            </a>
          </span>
        );
      })}
    </p>
  );
}
