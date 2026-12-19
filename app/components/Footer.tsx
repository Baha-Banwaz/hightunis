import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";
import { wordmarkFont } from "@/app/fonts";
import { Brand } from "@/app/components/Brand";
import { LanguageSwitcher } from "@/app/components/LanguageSwitcher";
import { FOOTER_TEXT } from "@/lib/i18n/text/shell";
import { localePath, type Locale } from "@/lib/i18n/locales";
import { placeIn } from "@/lib/hotels/labels";

const SOCIAL_LINKS = [
  { label: "Instagram", href: SITE_CONFIG.social.instagram },
  { label: "TikTok", href: SITE_CONFIG.social.tiktok },
  { label: "LinkedIn", href: SITE_CONFIG.social.linkedin },
].filter((s) => s.href);

export default function Footer({ locale = "en" }: { locale?: Locale }) {
  const text = FOOTER_TEXT[locale];
  // On the French site, links to English-only pages (the Journal, the legal pages) say so.
  const link = (href: string) => {
    const to = localePath(locale, href);
    return { href: to, hrefLang: locale === "fr" && !to.startsWith("/fr") ? "en" : undefined };
  };
  return (
    <footer className="bg-black text-white pt-24 pb-8 overflow-hidden">
      <div className="px-6 lg:px-12 max-w-[1600px] mx-auto border-t border-white/20 pt-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-12 mb-24">
          <div className="col-span-1 md:col-span-2">
            <span className="text-[10px] font-bold uppercase tracking-[3px] text-white/50 mb-6 block">{text.headquarters}</span>
            <p className="text-xl font-bold tracking-tight mb-8">
              {SITE_CONFIG.headquarters.line1}<br/>
              {placeIn(locale, SITE_CONFIG.headquarters.line2)}
            </p>
            <a translate="no" href={`mailto:${SITE_CONFIG.emails.hello}`} className="text-sm font-bold uppercase tracking-widest border-b border-white pb-1 hover:text-white/50 transition-colors">
              {SITE_CONFIG.emails.hello}
            </a>
          </div>

          <div>
             <span className="text-[10px] font-bold uppercase tracking-[3px] text-white/50 mb-6 block">{text.directory}</span>
             <ul className="space-y-4 text-xs font-bold uppercase tracking-[2px]">
               {text.directoryLinks.map(({ name, href }) => (
                 <li key={href}><Link {...link(href)} className="hover:text-white/50 transition-colors">{name}</Link></li>
               ))}
             </ul>
          </div>

          <div>
             <span className="text-[10px] font-bold uppercase tracking-[3px] text-white/50 mb-6 block">{text.legal}</span>
             <ul className="space-y-4 text-xs font-bold uppercase tracking-[2px]">
               {text.legalLinks.map(({ name, href }) => (
                 <li key={href}><Link {...link(href)} className="hover:text-white/50 transition-colors">{name}</Link></li>
               ))}
             </ul>
          </div>

          {SOCIAL_LINKS.length > 0 && (
            <div>
               <span className="text-[10px] font-bold uppercase tracking-[3px] text-white/50 mb-6 block">{text.social}</span>
               <ul className="space-y-4 text-xs font-bold uppercase tracking-[2px]">
                 {SOCIAL_LINKS.map(({ label, href }) => (
                   <li key={label}>
                     <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-white/50 transition-colors">
                       {label}
                     </a>
                   </li>
                 ))}
               </ul>
            </div>
          )}
        </div>

        {/* GIANT FOOTER BRANDING */}
        <div className="w-full text-center flex items-center justify-center pt-12 pb-8">
          {/* Decorative wordmark, deliberately not a heading: as an <h1> it gave
                every page on the site a second one. aria-hidden because the
                brand name is already announced by the navbar logo. */}
            <div aria-hidden="true" translate="no"
            style={{ letterSpacing: "-0.05em" }}
            className={`${wordmarkFont.className} text-[11vw] md:text-[12vw] leading-none uppercase whitespace-nowrap text-white`}
          >
              HIGHTUNIS
            </div>
        </div>

        <div className="flex flex-col md:flex-row justify-between items-center gap-6 mt-12 text-[10px] font-bold uppercase tracking-[2px] text-white/50">
          <p>&copy; {new Date().getFullYear()} <Brand />. {text.rights}</p>
          <div className="flex items-center gap-3">
            <span>{text.language}</span>
            <LanguageSwitcher className="text-white" tone="light" />
          </div>
        </div>
      </div>
    </footer>
  );
}
