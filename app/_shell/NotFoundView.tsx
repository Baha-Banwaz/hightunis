import Link from "next/link";
import { NOT_FOUND_TEXT } from "@/lib/i18n/text/shell";
import { localePath, type Locale } from "@/lib/i18n/locales";

/** The 404 page's content, in either language. */
export function NotFoundView({ locale }: { locale: Locale }) {
  const text = NOT_FOUND_TEXT[locale];
  return (
    <div className="bg-white text-black min-h-screen flex flex-col">
      <div className="flex-grow max-w-[1600px] w-full mx-auto px-6 lg:px-12 pt-32 pb-24">
        <p className="text-[10px] font-bold uppercase tracking-[3px] text-black/60 mb-8">{text.eyebrow}</p>
        <h1 className="text-6xl md:text-9xl font-black uppercase tracking-tighter leading-none border-b-2 border-black pb-8 mb-10">
          {text.heading}
        </h1>
        <p className="text-xl md:text-2xl font-medium tracking-tight max-w-2xl mb-16">{text.body}</p>

        <ul className="grid grid-cols-1 md:grid-cols-2 gap-px bg-black/20 border-2 border-black">
          {text.destinations.map((d) => {
            const href = localePath(locale, d.href);
            return (
              <li key={d.href} className="bg-white">
                <Link
                  href={href}
                  hrefLang={locale === "fr" && !href.startsWith("/fr") ? "en" : undefined}
                  className="group block p-8 h-full hover:bg-black hover:text-white transition-colors"
                >
                  <span className="text-2xl md:text-3xl font-black uppercase tracking-tighter block mb-3">{d.label}</span>
                  <span className="text-sm font-medium leading-[1.6] text-black/60 group-hover:text-white/70 transition-colors">
                    {d.note}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <Link
          href={localePath(locale, "/")}
          className="inline-block mt-14 text-[10px] font-bold uppercase tracking-[3px] border-b-2 border-black pb-1 hover:opacity-50 transition-opacity"
        >
          {text.back}
        </Link>
      </div>
    </div>
  );
}
